import { getAuthDictionary, type AuthDictionary } from "../auth/AuthRepository";
import { WorkerInboundMessageSchema } from "../schemas/worker";
import { logger } from "../utils/logger";
import { mockFleet } from "../utils/mockFleet";
import { LiveEsiService } from "../services/esi/LiveEsiService";
import { MockEsiService } from "../services/esi/MockEsiService";
import type { IEsiService } from "../services/esi/IEsiService";
import { NameCacheService } from "../services/NameCacheService";
import type { EsiResponse } from "../services/esi/esiClient";
import type { EsiCorporationStructure } from "../schemas/esi/corporation";
import { fetchCharacterData } from "./characterFetcher";
import type { WorkerContext } from "./types";
import { DEFAULT_OFFLINE_STATUS } from "../store/slices/types";

const POLLING_INTERVAL_SECONDS = 60;
const MS_PER_SECOND = 1000;

// Global state for polling loop
let isPolling = false;
let pollingTimeout: number | null = null;
let activeMockMode = false;
let pollGeneration = 0;
const expiredRefreshTokens = new Set<string>();

export function resetExpiredTokensForTests() {
  expiredRefreshTokens.clear();
}

function clearExpiredTokensForCharacter(charId: string) {
  const prefix = `${charId}:`;
  for (const key of expiredRefreshTokens) {
    if (key.startsWith(prefix)) {
      expiredRefreshTokens.delete(key);
    }
  }
}

async function readLatestAuthDict(fallback: AuthDictionary): Promise<AuthDictionary> {
  try {
    return await getAuthDictionary();
  } catch (err) {
    logger.error("ESI Worker: Failed to re-read auth dictionary after expiry", err);
    return fallback;
  }
}

function emitAuthExpiredUpdate(workerContext: WorkerContext, charId: string, logWarning = true) {
  if (logWarning) {
    logger.warn(`ESI Worker: OAuth session expired for character ${charId}; re-authentication required.`);
  }
  workerContext.postMessage({
    type: 'ESI_METRICS_UPDATE',
    payload: {
      characterId: charId,
      ...DEFAULT_OFFLINE_STATUS,
      authExpired: true,
    },
  });
}

export async function handleWorkerMessage(event: MessageEvent, workerContext: WorkerContext) {
  const parsed = WorkerInboundMessageSchema.safeParse(event.data);
  if (!parsed.success) {
    logger.error("ESI Worker: Rejected invalid inbound worker message", parsed.error);
    return;
  }
  const message = parsed.data;

  if (message.type === "PING") {
    workerContext.postMessage({ type: "PONG" });
  } else if (message.type === "START_POLLING") {
    if (!isPolling) {
      logger.info("ESI Worker: Polling started");
      activeMockMode = message.isMockMode ?? false;
      isPolling = true;
      const generation = ++pollGeneration;
      const esiService: IEsiService = activeMockMode
        ? new MockEsiService()
        : new LiveEsiService();
      const nameCache = new NameCacheService(esiService.universe, !activeMockMode);
      void pollLoop(workerContext, generation, esiService, nameCache);
    }
  } else if (message.type === "STOP_POLLING") {
    pollGeneration++;
    if (isPolling) {
      logger.info("ESI Worker: Polling stopped");
      if (pollingTimeout !== null) {
        workerContext.clearTimeout(pollingTimeout);
        pollingTimeout = null;
      }
      isPolling = false;
    }
  }
}

async function pollLoop(
  workerContext: WorkerContext,
  generation: number,
  esiService: IEsiService,
  nameCache: NameCacheService
) {
  const isCurrentGeneration = () => isPolling && pollGeneration === generation;
  if (!isCurrentGeneration()) return;

  const guardedContext: WorkerContext = {
    ...workerContext,
    postMessage: (msg: unknown) => {
      if (!isCurrentGeneration()) return;
      workerContext.postMessage(msg);
    },
  };

  try {
    await pollData(esiService, nameCache, guardedContext, isCurrentGeneration);
  } catch (err) {
    logger.error("ESI Worker: Unhandled error during poll cycle", err);
  } finally {
    if (isCurrentGeneration()) {
      pollingTimeout = workerContext.setTimeout(
        () => {
          void pollLoop(workerContext, generation, esiService, nameCache);
        },
        POLLING_INTERVAL_SECONDS * MS_PER_SECOND,
      );
    }
  }
}

async function pollData(
  esiService: IEsiService,
  nameCache: NameCacheService,
  workerContext: WorkerContext,
  isCurrentGeneration: () => boolean
): Promise<void> {
  const isMockMode = activeMockMode;
  const structuresCache = new Map<
    number,
    Promise<EsiResponse<EsiCorporationStructure[]> | null>
  >();
  let authDict: AuthDictionary = {};
  if (!isMockMode) {
    try {
      authDict = await getAuthDictionary();
    } catch (err) {
      logger.error("ESI Worker: Failed to get auth tokens", err);
      return;
    }
  }

  if (!isCurrentGeneration()) return;

  const characterIds = isMockMode
    ? mockFleet.map((c) => c.characterId)
    : Object.keys(authDict);

  if (!isMockMode) {
    if (characterIds.length === 0) {
      workerContext.postMessage({ type: 'AUTH_SYNC', payload: { authenticatedIds: [] } });
      logger.info("ESI Worker: No auth tokens found in indexedDB.");
      return;
    }
    const characters = characterIds
      .map((id) => {
        const entry = authDict[id];
        if (!entry?.characterName) return null;
        return {
          characterId: id,
          characterName: entry.characterName,
          ...(entry.scopes !== undefined ? { scopes: entry.scopes } : {}),
        };
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
    workerContext.postMessage({
      type: 'AUTH_SYNC',
      payload: {
        authenticatedIds: characterIds,
        ...(characters.length > 0 ? { characters } : {}),
      },
    });
  }

  const characterPromises = characterIds.map(async (charId) => {
    const tokenInfo = isMockMode ? undefined : authDict[charId];
    const tokenKey = !isMockMode && tokenInfo?.refreshToken
      ? `${charId}:${tokenInfo.refreshToken}`
      : null;

    if (tokenKey && expiredRefreshTokens.has(tokenKey)) {
      emitAuthExpiredUpdate(workerContext, charId, false);
      return;
    }

    const isCharacterStillAuthenticated = async () =>
      Boolean((await readLatestAuthDict(authDict))[charId]?.refreshToken);

    const { authExpired } = await fetchCharacterData(
      charId,
      tokenInfo,
      isMockMode,
      workerContext,
      esiService,
      nameCache,
      structuresCache,
      isCharacterStillAuthenticated
    );

    if (isMockMode || !isCurrentGeneration()) return;

    if (!authExpired) {
      clearExpiredTokensForCharacter(charId);
      return;
    }

    const latestDict = await readLatestAuthDict(authDict);
    const latestToken = latestDict[charId];
    if (!latestToken?.refreshToken) {
      clearExpiredTokensForCharacter(charId);
      return;
    }

    if (latestToken.refreshToken === tokenInfo?.refreshToken) {
      expiredRefreshTokens.add(`${charId}:${latestToken.refreshToken}`);
      emitAuthExpiredUpdate(workerContext, charId);
      return;
    }

    const rotatedKey = `${charId}:${latestToken.refreshToken}`;
    if (expiredRefreshTokens.has(rotatedKey)) {
      emitAuthExpiredUpdate(workerContext, charId, false);
      return;
    }

    const retryOutcome = await fetchCharacterData(
      charId,
      latestToken,
      false,
      workerContext,
      esiService,
      nameCache,
      structuresCache,
      isCharacterStillAuthenticated
    );
    if (!retryOutcome.authExpired) {
      clearExpiredTokensForCharacter(charId);
      return;
    }

    const postRetryDict = await readLatestAuthDict(latestDict);
    const postRetryToken = postRetryDict[charId];
    if (!postRetryToken?.refreshToken) {
      clearExpiredTokensForCharacter(charId);
      return;
    }
    if (postRetryToken.refreshToken === latestToken.refreshToken) {
      expiredRefreshTokens.add(rotatedKey);
    }
    emitAuthExpiredUpdate(workerContext, charId);
  });

  await Promise.allSettled(characterPromises);
  if (!isCurrentGeneration()) return;
  workerContext.postMessage({ type: 'POLL_COMPLETE', timestamp: Date.now() });
}
