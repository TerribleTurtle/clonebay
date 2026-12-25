import {
  calculatePiStatus,
  MS_IN_HOUR,
  YELLOW_THRESHOLD_HOURS,
  type PiPinState,
} from '../../utils/thresholds';
import { type EsiPlanet } from '../../schemas/esi';
import type { PiTimerEntry, StatusLight } from '../../schemas/storage';
import type { EsiResponse } from '../../services/esi/esiClient';

import { logger } from '../../utils/logger';
import { OAuthExpiredError } from '../../errors/AuthErrors';

import { IEsiService } from '../../services/esi/IEsiService';
import { PI_SDE_DATA } from '../../utils/piSdeData';
import { formatDuration } from '../../utils/formatters';

const PI_GROUP_COMMAND_CENTER = 1043;
const PI_GROUP_SPACEPORT = 1048;
const PI_GROUP_STORAGE_FACILITY = 1064;
const PI_GROUP_EXTRACTOR_CONTROL_UNIT = 1063;

function buildPiTimers(
  planets: EsiPlanet[],
  allPins: PiPinState[],
  resolvedNames: Record<number, string>,
  now: number
): PiTimerEntry[] {
  const yellowThresholdMs = YELLOW_THRESHOLD_HOURS * MS_IN_HOUR;
  const planetById = new Map(planets.map((p) => [p.planet_id, p]));
  const timers: PiTimerEntry[] = [];

  for (const pin of allPins) {
    if (!pin.isExtractor || pin.planetId <= 0) continue;
    const planetInfo = planetById.get(pin.planetId);
    const parsedExpiry = pin.extractorExpiryTime
      ? new Date(pin.extractorExpiryTime).getTime()
      : Number.NaN;
    const expiresAt = Number.isFinite(parsedExpiry) ? parsedExpiry : null;

    let timerStatus: StatusLight = 'Green';
    if (expiresAt === null || expiresAt <= now) {
      timerStatus = 'Red';
    } else if (expiresAt - now < yellowThresholdMs) {
      timerStatus = 'Yellow';
    }

    timers.push({
      planetId: pin.planetId,
      planetName: resolvedNames[pin.planetId] || `Planet ${pin.planetId}`,
      systemName:
        planetInfo && resolvedNames[planetInfo.solar_system_id]
          ? resolvedNames[planetInfo.solar_system_id]!
          : 'Unknown System',
      ...(planetInfo?.planet_type ? { planetType: planetInfo.planet_type } : {}),
      expiresAt,
      status: timerStatus,
    });
  }

  return timers.sort((a, b) => {
    if (a.expiresAt === null && b.expiresAt === null) return a.planetId - b.planetId;
    if (a.expiresAt === null) return -1;
    if (b.expiresAt === null) return 1;
    return a.expiresAt - b.expiresAt;
  });
}

export async function processPi(
  charId: string,
  planetsResult: EsiResponse<EsiPlanet[]> | null,
  esiService: IEsiService,
  accessToken: string,
  nameCache: import('../../services/NameCacheService').NameCacheService,
  postMessage: (msg: unknown) => void
) {
  if (planetsResult && planetsResult.data) {
    try {
      const planets = planetsResult.data;
      const layoutsSettled = await Promise.allSettled(
        planets.map((p) => esiService.industry.getPlanetLayout(charId, accessToken, p.planet_id))
      );
      for (const settled of layoutsSettled) {
        if (
          settled.status === 'rejected' &&
          settled.reason instanceof OAuthExpiredError &&
          settled.reason.characterId === charId
        ) {
          throw settled.reason;
        }
      }
      const successfulLayouts = layoutsSettled.filter((r) => r.status === 'fulfilled');
      if (planets.length > 0 && successfulLayouts.length === 0) {
        throw new Error('All PI layout requests failed to fetch.');
      }

      const layouts = layoutsSettled.map((r) => (r.status === 'fulfilled' ? r.value : null));
      const allPins: PiPinState[] = [];
      for (let i = 0; i < layouts.length; i++) {
        const layoutRes = layouts[i];
        const planetId = planets[i]?.planet_id || 0;
        if (!layoutRes?.data?.pins) continue;

        for (const pin of layoutRes.data.pins) {
          const sdeData = PI_SDE_DATA[pin.type_id];
          if (!sdeData) continue;

          const groupId = sdeData.group_id;
          const isStorage =
            groupId === PI_GROUP_COMMAND_CENTER ||
            groupId === PI_GROUP_SPACEPORT ||
            groupId === PI_GROUP_STORAGE_FACILITY;
          const isExtractor = groupId === PI_GROUP_EXTRACTOR_CONTROL_UNIT;

          const pinState: PiPinState = {
            planetId,
            isExtractor,
            isStorage,
            hasUnroutedMaterials: false,
          };

          if (isStorage) {
            if (sdeData.capacity !== undefined) {
              pinState.storageCapacity = sdeData.capacity;
            }
            let storageUsed = 0;
            for (const item of pin.contents ?? []) {
              storageUsed += item.amount * (PI_SDE_DATA[item.type_id]?.volume || 0);
            }
            pinState.storageUsed = storageUsed;
          }
          if (pin.expiry_time !== undefined) pinState.extractorExpiryTime = pin.expiry_time;
          allPins.push(pinState);
        }
      }

      const now = Date.now();
      const { status, alerts } = calculatePiStatus(allPins, now);
      const idsToResolve = Array.from(
        new Set([
          ...planets.map((p) => p.planet_id),
          ...planets.map((p) => p.solar_system_id).filter((id): id is number => id !== undefined),
        ])
      );
      const resolvedNames =
        idsToResolve.length > 0 ? await nameCache.resolveIdsToNames(idsToResolve) : {};

      const piTimers = buildPiTimers(planets, allPins, resolvedNames, now);
      const piContext: { alerts: string[] } = { alerts: [] };

      if (alerts.length > 0) {
        piContext.alerts = alerts.map((a) => {
          if (a.type === 'dormant') return a.message;
          const planetInfo = planets.find((p) => p.planet_id === a.planetId);
          const planetName = resolvedNames[a.planetId] || `Planet ${a.planetId}`;
          const systemName =
            planetInfo && resolvedNames[planetInfo.solar_system_id]
              ? resolvedNames[planetInfo.solar_system_id]!
              : 'Unknown System';
          const typeName = planetInfo?.planet_type ? ` (${planetInfo.planet_type})` : '';
          let timerStr = '';
          if (a.message.includes('Extraction Program')) {
            const pin = allPins.find((p) => p.planetId === a.planetId && p.isExtractor);
            if (pin?.extractorExpiryTime) {
              const remaining = Math.max(0, new Date(pin.extractorExpiryTime).getTime() - now);
              timerStr = ` (${formatDuration(remaining)})`;
            }
          }
          return `${systemName} - ${planetName}${typeName}: ${a.message}${timerStr}`;
        });
      } else if (planets.length === 0) {
        piContext.alerts.push('No Planetary Interaction networks detected.');
      } else {
        piContext.alerts.push(`${planets.length} Planets Active.`);
        for (const timer of piTimers) {
          if (timer.expiresAt === null) continue;
          const remaining = Math.max(0, timer.expiresAt - now);
          const sysLabel = timer.systemName === 'Unknown System' ? 'Unknown' : timer.systemName;
          piContext.alerts.push(`${sysLabel} - ${timer.planetName}: ${formatDuration(remaining)}`);
        }
      }

      postMessage({
        type: 'ESI_DATA_UPDATE',
        payload: { characterId: charId, dataType: 'pi', status, piContext, piTimers },
      });
    } catch (error) {
      logger.error(`ESI Worker: Error processing PI layouts for ${charId}`, error);
      postMessage({
        type: 'ESI_DATA_UPDATE',
        payload: { characterId: charId, dataType: 'pi', status: 'Red' },
      });
      throw error;
    }
  } else if (planetsResult?.status === 'Offline') {
    postMessage({
      type: 'ESI_DATA_UPDATE',
      payload: { characterId: charId, dataType: 'pi', status: 'Offline' },
    });
  } else {
    postMessage({
      type: 'ESI_DATA_UPDATE',
      payload: { characterId: charId, dataType: 'pi', status: 'Red' },
    });
  }
}
