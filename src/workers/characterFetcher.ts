import { getAuthDictionary } from "../auth/AuthRepository";
import { extractJwtScopes } from "../auth/esiAuth";
import { ALL_ESI_SCOPES, ESI_SCOPE, hasGrantedScope } from "../config/scopePacks";
import { logger } from "../utils/logger";
import { processNotifications } from "./processors/notificationProcessor";
import { processStructures } from "./processors/structureProcessor";
import { fetchAndProcessMetrics } from "./fetchers/metricsFetcher";
import { fetchAndProcessSkills } from "./fetchers/skillsFetcher";
import { fetchAndProcessIndustry } from "./fetchers/industryFetcher";
import { fetchAndProcessPi } from "./fetchers/piFetcher";
import { fetchAndProcessNotifications } from "./fetchers/notificationsFetcher";
import { EsiRequestCache } from "./fetchers/EsiRequestCache";
import { deleteCharacterNotifications } from "../repositories/NotificationRepository";
import { deleteCharacterWalletJournal } from "../repositories/WalletJournalRepository";
import { deleteCachedCharacterEsiData } from "../services/esi/esiCache";
import { NameCacheService, removeCharacterFromNameCache } from "../services/NameCacheService";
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

function resolveCharacterGrantedScopes(
  tokenInfo: CharacterAuthToken | undefined,
  isMockMode: boolean
): string[] | null {
  if (isMockMode) {
    return [...ALL_ESI_SCOPES];
  }
  if (!tokenInfo) {
    return null;
  }
  if (tokenInfo.scopes !== undefined) {
    return [...tokenInfo.scopes];
  }
  return extractJwtScopes(tokenInfo.accessToken);
}

async function fetchMockNotificationsWithoutIdb(
  charId: string,
  workerContext: WorkerContext,
  esiService: IEsiService,
  cache: EsiRequestCache,
  grantedScopes?: ReadonlySet<string>,
  nameCache?: NameCacheService
): Promise<void> {
  if (!hasGrantedScope(grantedScopes, ESI_SCOPE.READ_NOTIFICATIONS)) {
    workerContext.postMessage({ type: 'ESI_DATA_UPDATE', payload: { characterId: charId, dataType: 'war', status: 'Offline' } });
    return;
  }
  try {
    const notificationsResponse = await cache.getNotifications();
    if (notificationsResponse?.data) {
      await processNotifications(
        charId,
        notificationsResponse.data,
        esiService,
        (msg) => workerContext.postMessage(msg),
        nameCache
      );
    } else if (notificationsResponse?.status === 'Offline') {
      workerContext.postMessage({ type: 'ESI_DATA_UPDATE', payload: { characterId: charId, dataType: 'war', status: 'Offline' } });
    } else {
      workerContext.postMessage({ type: 'ESI_DATA_UPDATE', payload: { characterId: charId, dataType: 'war', status: 'Red' } });
    }
  } catch (err) {
    logger.error(`ESI Worker: Error processing mock notifications for ${charId}`, err);
    if (!(err instanceof OAuthExpiredError && err.characterId === charId)) {
      workerContext.postMessage({ type: 'ESI_DATA_UPDATE', payload: { characterId: charId, dataType: 'war', status: 'Red' } });
    }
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
    const resolvedScopes = resolveCharacterGrantedScopes(tokenInfo, isMockMode);
    const grantedScopes = resolvedScopes !== null ? new Set(resolvedScopes) : undefined;

    const cache = new EsiRequestCache(esiService, charId, accessToken, grantedScopes);

    const batchedPayload: Record<string, unknown> = {
      characterId: charId,
      ...(resolvedScopes !== null ? { grantedScopes: resolvedScopes } : {}),
    };

    const interceptorContext: WorkerContext = {
      ...workerContext,
      postMessage: (msg: unknown) => {
        if (typeof msg === 'object' && msg !== null) {
          const candidate: WorkerMsg = msg;
          if (candidate.type === 'ESI_DATA_UPDATE' && candidate.payload) {
            const {
              dataType,
              status,
              data,
              skillsContext,
              activeSkillFinishAt,
              queueFinishAt,
              piContext,
              piTimers,
              indyContext,
              indyTimers,
              warContext,
              maxClones,
            } = candidate.payload;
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
            if (dataType === 'skills' && status !== 'Offline') {
              const ctxActiveFinish =
                typeof skillsContext === 'object' &&
                skillsContext !== null &&
                'activeSkillFinishAt' in skillsContext &&
                typeof skillsContext.activeSkillFinishAt === 'number'
                  ? skillsContext.activeSkillFinishAt
                  : undefined;
              const ctxQueueFinish =
                typeof skillsContext === 'object' &&
                skillsContext !== null &&
                'queueFinishAt' in skillsContext &&
                typeof skillsContext.queueFinishAt === 'number'
                  ? skillsContext.queueFinishAt
                  : undefined;
              if (skillsContext) batchedPayload['skillsContext'] = skillsContext;
              batchedPayload['activeSkillFinishAt'] =
                typeof activeSkillFinishAt === 'number' ? activeSkillFinishAt : ctxActiveFinish;
              batchedPayload['queueFinishAt'] =
                typeof queueFinishAt === 'number' ? queueFinishAt : ctxQueueFinish;
            }
            if (dataType === 'pi' && status !== 'Offline') {
              if (piContext) batchedPayload['piContext'] = piContext;
              batchedPayload['piTimers'] = Array.isArray(piTimers) ? piTimers : undefined;
            }
            if (dataType === 'industry' && status !== 'Offline') {
              if (indyContext) batchedPayload['indyContext'] = indyContext;
              batchedPayload['indyTimers'] = Array.isArray(indyTimers) ? indyTimers : undefined;
            }
            const nestedWarContext =
              typeof data === 'object' && data !== null && 'warContext' in data
                ? data.warContext
                : undefined;
            const resolvedWarContext = warContext ?? nestedWarContext;
            if (resolvedWarContext) batchedPayload['warContext'] = resolvedWarContext;
            if (maxClones !== undefined) batchedPayload['maxClones'] = maxClones;
          } else if (candidate.type === 'ESI_METRICS_UPDATE' && candidate.payload) {
            const { characterId: _characterId, ...metrics } = candidate.payload;
            Object.assign(batchedPayload, metrics);
          } else {
            workerContext.postMessage(msg);
          }
        } else {
          workerContext.postMessage(msg);
        }
      }
    };

    const effectiveNameCache = isMockMode
      ? new NameCacheService(esiService.universe, false)
      : nameCache;

    const results = await Promise.allSettled([
      fetchAndProcessMetrics(charId, tokenInfo?.characterName, isMockMode, interceptorContext, esiService, accessToken, effectiveNameCache, cache, grantedScopes),
      fetchAndProcessSkills(charId, interceptorContext, effectiveNameCache, cache, grantedScopes),
      fetchAndProcessIndustry(charId, interceptorContext, effectiveNameCache, cache, grantedScopes),
      fetchAndProcessPi(charId, interceptorContext, esiService, accessToken, effectiveNameCache, cache, grantedScopes),
      isMockMode
        ? fetchMockNotificationsWithoutIdb(charId, interceptorContext, esiService, cache, grantedScopes, effectiveNameCache)
        : fetchAndProcessNotifications(charId, interceptorContext, esiService, cache, grantedScopes, effectiveNameCache),
      processStructures(charId, esiService, accessToken, structuresCache, (msg) => interceptorContext.postMessage(msg), grantedScopes)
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
