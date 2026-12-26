import {
  calculatePiStatus,
  evaluateStorage,
  MS_IN_HOUR,
  YELLOW_THRESHOLD_HOURS,
  type PiAlert,
  type PiPinState,
} from '../../utils/thresholds';
import { type EsiPlanet } from '../../schemas/esi';
import type { PiTimerEntry, StatusLight } from '../../schemas/storage';
import { getAdjustedNow, type EsiResponse } from '../../services/esi/esiClient';

import { logger } from '../../utils/logger';
import { OAuthExpiredError } from '../../errors/AuthErrors';

import { IEsiService } from '../../services/esi/IEsiService';
import { PI_SDE_DATA } from '../../utils/piSdeData';
import { formatDuration } from '../../utils/formatters';

const PI_GROUP_COMMAND_CENTER = 1043;
const PI_GROUP_SPACEPORT = 1048;
const PI_GROUP_STORAGE_FACILITY = 1064;
const PI_GROUP_EXTRACTOR_CONTROL_UNIT = 1063;

function worstStatus(a: StatusLight, b: StatusLight): StatusLight {
  if (a === 'Red' || b === 'Red') return 'Red';
  if (a === 'Yellow' || b === 'Yellow') return 'Yellow';
  if (a === 'Green' || b === 'Green') return 'Green';
  return 'Offline';
}

function computePlanetStorageAndRouteStatus(pins: PiPinState[]): StatusLight {
  let planetStatus: StatusLight = 'Green';
  for (const pin of pins) {
    if (pin.hasUnroutedMaterials) {
      planetStatus = 'Red';
    }
    const storageEval = evaluateStorage(pin);
    planetStatus = worstStatus(planetStatus, storageEval.status);
  }
  return planetStatus;
}

function buildPiTimers(
  planets: EsiPlanet[],
  allPins: PiPinState[],
  failedPlanetIds: ReadonlySet<number>,
  planetStatusById: ReadonlyMap<number, StatusLight>,
  resolvedNames: Record<number, string>,
  now: number
): PiTimerEntry[] {
  const yellowThresholdMs = YELLOW_THRESHOLD_HOURS * MS_IN_HOUR;
  const pinsByPlanet = new Map<number, PiPinState[]>();
  for (const pin of allPins) {
    if (pin.planetId <= 0) continue;
    const list = pinsByPlanet.get(pin.planetId);
    if (list) list.push(pin);
    else pinsByPlanet.set(pin.planetId, [pin]);
  }

  const timers: PiTimerEntry[] = [];

  for (const planet of planets) {
    const planetId = planet.planet_id;
    const planetName = resolvedNames[planetId] || `Planet ${planetId}`;
    const systemName = resolvedNames[planet.solar_system_id] ?? 'Unknown System';
    const planetType = planet.planet_type;

    if (failedPlanetIds.has(planetId)) {
      timers.push({
        planetId,
        planetName,
        systemName,
        ...(planetType ? { planetType } : {}),
        expiresAt: null,
        status: 'Red',
      });
      continue;
    }

    const planetPins = pinsByPlanet.get(planetId) ?? [];
    const extractors = planetPins.filter((pin) => pin.isExtractor);
    const storageRouteStatus = computePlanetStorageAndRouteStatus(planetPins);

    if (extractors.length > 0) {
      for (const pin of extractors) {
        const parsedExpiry = pin.extractorExpiryTime
          ? new Date(pin.extractorExpiryTime).getTime()
          : Number.NaN;
        const expiresAt = Number.isFinite(parsedExpiry) ? parsedExpiry : null;

        let extractorStatus: StatusLight = 'Green';
        if (expiresAt === null || expiresAt <= now) {
          extractorStatus = 'Red';
        } else if (expiresAt - now < yellowThresholdMs) {
          extractorStatus = 'Yellow';
        }

        timers.push({
          planetId,
          ...(pin.pinId !== undefined ? { pinId: pin.pinId } : {}),
          planetName,
          systemName,
          ...(planetType ? { planetType } : {}),
          expiresAt,
          status: worstStatus(extractorStatus, storageRouteStatus),
        });
      }
    } else {
      // Factory-only colony (no extractors): keep visible with planet's evaluated status
      const factoryStatus = planetStatusById.get(planetId) ?? storageRouteStatus;
      const firstPinId = planetPins[0]?.pinId;
      timers.push({
        planetId,
        ...(firstPinId !== undefined ? { pinId: firstPinId } : {}),
        planetName,
        systemName,
        ...(planetType ? { planetType } : {}),
        expiresAt: null,
        status: factoryStatus,
      });
    }
  }

/* eslint-disable no-magic-numbers */
const PI_TIMER_URGENCY_RANK = {
  redNull: 0,
  redTimed: 1,
  yellowNull: 2,
  yellowTimed: 3,
  greenTimed: 4,
  greenNull: 5,
  offline: 6,
} as const;
/* eslint-enable no-magic-numbers */

function getPiTimerSortRank(timer: PiTimerEntry): number {
  if (timer.status === 'Red') {
    return timer.expiresAt === null ? PI_TIMER_URGENCY_RANK.redNull : PI_TIMER_URGENCY_RANK.redTimed;
  }
  if (timer.status === 'Yellow') {
    return timer.expiresAt === null
      ? PI_TIMER_URGENCY_RANK.yellowNull
      : PI_TIMER_URGENCY_RANK.yellowTimed;
  }
  if (timer.status === 'Green') {
    return timer.expiresAt === null
      ? PI_TIMER_URGENCY_RANK.greenNull
      : PI_TIMER_URGENCY_RANK.greenTimed;
  }
  return PI_TIMER_URGENCY_RANK.offline;
}

  return timers.sort((a, b) => {
    const rankDiff = getPiTimerSortRank(a) - getPiTimerSortRank(b);
    if (rankDiff !== 0) return rankDiff;
    if (a.expiresAt !== null && b.expiresAt !== null && a.expiresAt !== b.expiresAt) {
      return a.expiresAt - b.expiresAt;
    }
    if (a.planetId !== b.planetId) return a.planetId - b.planetId;
    return (a.pinId ?? 0) - (b.pinId ?? 0);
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

      const now = getAdjustedNow();
      const layouts = layoutsSettled.map((r) => (r.status === 'fulfilled' ? r.value : null));
      const allPins: PiPinState[] = [];
      const failedPlanetIds = new Set<number>();
      let hasAnyValidLayout = false;

      for (let i = 0; i < layouts.length; i++) {
        const settled = layoutsSettled[i];
        const layoutRes = layouts[i];
        const planetId = planets[i]?.planet_id || 0;
        if (settled?.status === 'rejected' || !layoutRes?.data?.pins) {
          if (planetId > 0) {
            failedPlanetIds.add(planetId);
          }
          continue;
        }
        hasAnyValidLayout = true;

        const routes = layoutRes.data.routes;
        const outgoingRouteSources = new Set(
          (routes ?? []).map((route) => route.source_pin_id)
        );

        for (const pin of layoutRes.data.pins) {
          const sdeData = PI_SDE_DATA[pin.type_id];
          if (!sdeData) continue;

          const groupId = sdeData.group_id;
          const isStorage =
            groupId === PI_GROUP_COMMAND_CENTER ||
            groupId === PI_GROUP_SPACEPORT ||
            groupId === PI_GROUP_STORAGE_FACILITY;
          const isExtractor = groupId === PI_GROUP_EXTRACTOR_CONTROL_UNIT;

          const extractorHasOutput =
            isExtractor &&
            ((pin.expiry_time !== undefined && new Date(pin.expiry_time).getTime() > now) ||
              pin.extractor_details?.product_type_id !== undefined ||
              (pin.contents?.some((item) => item.amount > 0) ?? false));
          const hasUnroutedMaterials =
            Array.isArray(routes) && extractorHasOutput && !outgoingRouteSources.has(pin.pin_id);

          const pinState: PiPinState = {
            planetId,
            pinId: pin.pin_id,
            isExtractor,
            isStorage,
            hasUnroutedMaterials,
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

      const evalResult = calculatePiStatus(allPins, now);
      let status: StatusLight =
        planets.length > 0 && allPins.length === 0 && hasAnyValidLayout
          ? 'Green'
          : evalResult.status;
      const alerts: PiAlert[] = [...evalResult.alerts];

      const planetStatusById = new Map<number, StatusLight>();
      for (const planet of planets) {
        const planetPins = allPins.filter((pin) => pin.planetId === planet.planet_id);
        if (planetPins.length > 0) {
          planetStatusById.set(planet.planet_id, calculatePiStatus(planetPins, now).status);
        } else if (!failedPlanetIds.has(planet.planet_id)) {
          planetStatusById.set(planet.planet_id, 'Green');
        }
      }

      for (const failedPlanetId of failedPlanetIds) {
        status = 'Red';
        alerts.push({ type: 'planet', planetId: failedPlanetId, message: 'Layout Fetch Failed' });
      }

      const idsToResolve = Array.from(
        new Set([
          ...planets.map((p) => p.planet_id),
          ...planets.map((p) => p.solar_system_id).filter((id): id is number => id !== undefined),
        ])
      );
      const rawResolved =
        idsToResolve.length > 0 ? await nameCache.resolveIdsToNames(idsToResolve) : {};
      const resolvedNames: Record<number, string> = { ...rawResolved };

      const unresolvedPlanetIds = planets
        .map((p) => p.planet_id)
        .filter((id) => !resolvedNames[id]);
      const getPlanet = esiService.universe?.getPlanet;
      if (unresolvedPlanetIds.length > 0 && getPlanet) {
        const planetResponses = await Promise.allSettled(
          unresolvedPlanetIds.map((id) => getPlanet.call(esiService.universe, id))
        );
        for (let i = 0; i < unresolvedPlanetIds.length; i++) {
          const settled = planetResponses[i];
          const planetId = unresolvedPlanetIds[i];
          if (settled?.status === 'fulfilled' && settled.value?.data?.name && planetId !== undefined) {
            resolvedNames[planetId] = settled.value.data.name;
          }
        }
      }

      const piTimers = buildPiTimers(planets, allPins, failedPlanetIds, planetStatusById, resolvedNames, now);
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
            const pin =
              a.pinId !== undefined
                ? allPins.find((p) => p.planetId === a.planetId && p.pinId === a.pinId)
                : allPins.find((p) => p.planetId === a.planetId && p.isExtractor);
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
