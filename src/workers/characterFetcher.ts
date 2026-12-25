import { getAuthDictionary } from "../auth/AuthRepository";
import { logger } from "../utils/logger";
import { processNotifications } from "./processors/notificationProcessor";
import { processStructures } from "./processors/structureProcessor";
import { fetchAndProcessMetrics } from "./fetchers/metricsFetcher";
import { fetchAndProcessSkills } from "./fetchers/skillsFetcher";
import { fetchAndProcessIndustry } from "./fetchers/industryFetcher";
import { fetchAndProcessPi } from "./fetchers/piFetcher";
import { fetchAndProcessNotifications } from "./fetchers/notificationsFetcher";
import { fetchAndProcessWalletJournal } from "./fetchers/journalFetcher";
import { EsiRequestCache } from "./fetchers/EsiRequestCache";
import { deleteCharacterNotifications } from "../repositories/NotificationRepository";
import { deleteCharacterWalletJournal } from "../repositories/WalletJournalRepository";
import { deleteCachedCharacterEsiData } from "../services/esi/esiCache";
import { removeCharacterFromNameCache, type NameCacheService } from "../services/NameCacheService";
import type { IEsiService } from "../services/esi/IEsiService";
import type { EsiResponse } from "../services/esi/esiClient";
import type { EsiCorporationStructure } from "../schemas/esi/corporation";
import type { WorkerContext, CharacterAuthToken } from "./types";
import { OAuthExpiredError } from "../errors/AuthErrors";

interface WorkerMsg {
  type?: string;
  payload?: Record<string, unknown>;
}

function extractCorpIdsFromStructures(rawStructures: unknown): number[] {
  if (!Array.isArray(rawStructures)) {
    return [];
  }
  const corpIds = new Set<number>();
  for (const item of rawStructures) {
    if (typeof item === 'object' && item !== null && 'corporation_id' in item) {
      const corpId = item.corporation_id;
      if (typeof corpId === 'number' && Number.isInteger(corpId) && corpId > 0) {
        corpIds.add(corpId);
      }
    }
  }
  return Array.from(corpIds);
}

async function fetchMockNotificationsWithoutIdb(
  charId: string,
  workerContext: WorkerContext,
  esiService: IEsiService,
  cache: EsiRequestCache
): Promise<void> {
  try {
    const notificationsResponse = await cache.getNotifications();
    if (notificationsResponse?.data) {
      await processNotifications(charId, notificationsResponse.data, esiService, (msg) =>
        workerContext.postMessage(msg)
      );
    }
  } catch (err) {
    logger.error(`ESI Worker: Error processing mock notifications for ${charId}`, err);
    throw err;
  }
}

export async function fetchCharacterData(
  charId: string,
  tokenInfo: CharacterAuthToken | undefined,
  isMockMode: boolean,
  workerContext: WorkerContext,
  esiService: IEsiService,
  nameCache: NameCacheService,
  structuresCache: Map<number, Promise<EsiResponse<EsiCorporationStructure[]> | null>>,
  confirmCharacterActive?: () => Promise<boolean>
): Promise<{ authExpired: boolean }> {
  try {
    if (!isMockMode && tokenInfo === undefined) {
      return { authExpired: false };
    }
    const accessToken = tokenInfo?.accessToken || "mock_token";

    const cache = new EsiRequestCache(esiService, charId, accessToken);

    const batchedPayload: Record<string, unknown> = { characterId: charId };

    const interceptorContext: WorkerContext = {
      ...workerContext,
      postMessage: (msg: unknown) => {
        if (typeof msg === 'object' && msg !== null) {
          const candidate: WorkerMsg = msg;
          if (candidate.type === 'ESI_DATA_UPDATE' && candidate.payload) {
            const { dataType, status, data, skillsContext, piContext, indyContext, warContext, maxClones } = candidate.payload;
            const stateKey =
              dataType === 'war'
                ? 'warStatus'
                : dataType === 'structures'
                  ? 'structureStatus'
                  : String(dataType);
            batchedPayload[stateKey] = status;
            if (dataType === 'structures' && status !== 'Offline' && Array.isArray(data)) {
              batchedPayload['structures'] = data;
            }
            if (skillsContext) batchedPayload['skillsContext'] = skillsContext;
            if (piContext) batchedPayload['piContext'] = piContext;
            if (indyContext) batchedPayload['indyContext'] = indyContext;
            const nestedWarContext =
              typeof data === 'object' && data !== null && 'warContext' in data
                ? data.warContext
                : undefined;
            const resolvedWarContext = warContext ?? nestedWarContext;
            if (resolvedWarContext) batchedPayload['warContext'] = resolvedWarContext;
            if (maxClones !== undefined) batchedPayload['maxClones'] = maxClones;
          } else if (candidate.type === 'ESI_METRICS_UPDATE' && candidate.payload) {
            // eslint-disable-next-line @typescript-eslint/no-unused-vars
            const { characterId, ...metrics } = candidate.payload;
            Object.assign(batchedPayload, metrics);
          } else {
            workerContext.postMessage(msg);
          }
        } else {
          workerContext.postMessage(msg);
        }
      }
    };

    const results = await Promise.allSettled([
      fetchAndProcessMetrics(charId, tokenInfo?.characterName, isMockMode, interceptorContext, esiService, accessToken, nameCache, cache),
      fetchAndProcessSkills(charId, interceptorContext, nameCache, cache),
      fetchAndProcessIndustry(charId, interceptorContext, nameCache, cache),
      fetchAndProcessPi(charId, interceptorContext, esiService, accessToken, nameCache, cache),
      isMockMode
        ? fetchMockNotificationsWithoutIdb(charId, interceptorContext, esiService, cache)
        : fetchAndProcessNotifications(charId, interceptorContext, esiService, cache),
      isMockMode ? Promise.resolve() : fetchAndProcessWalletJournal(charId, cache),
      processStructures(charId, esiService, accessToken, structuresCache, (msg) => interceptorContext.postMessage(msg))
    ]);

    if (!isMockMode && confirmCharacterActive && !(await confirmCharacterActive())) {
      const remainingCharacterIds = await getAuthDictionary()
        .then((dict) => Object.keys(dict))
        .catch((dictErr: unknown) => {
          logger.error(`ESI Worker: Failed to read remaining characters during raced delete cleanup for ${charId}:`, dictErr);
          return undefined;
        });
      const removedCorpIds = extractCorpIdsFromStructures(batchedPayload['structures']);
      const cleanupResults = await Promise.allSettled([
        deleteCharacterNotifications(charId),
        deleteCharacterWalletJournal(charId),
        deleteCachedCharacterEsiData(
          charId,
          remainingCharacterIds !== undefined
            ? { remainingCharacterIds, removedCorpIds }
            : undefined
        ),
        removeCharacterFromNameCache(
          charId,
          remainingCharacterIds !== undefined && remainingCharacterIds.length === 0
        ),
      ]);
      for (const cleanup of cleanupResults) {
        if (cleanup.status === 'rejected') {
          logger.error(`ESI Worker: Failed to purge raced IDB caches for ${charId}:`, cleanup.reason);
        }
      }
      return { authExpired: false };
    }

    const authExpired = results.some(
      (result) =>
        result.status === 'rejected' &&
        result.reason instanceof OAuthExpiredError &&
        result.reason.characterId === charId
    );

    if (authExpired) {
      return { authExpired: true };
    }

    batchedPayload['authExpired'] = false;
    workerContext.postMessage({ type: 'ESI_METRICS_UPDATE', payload: batchedPayload });
    return { authExpired: false };

  } catch (err) {
    logger.error(`ESI Worker: Critical error in character loop for ${charId}:`, err);
    throw err;
  }
}
