import { logger } from "../../utils/logger";
import { processMetrics } from "../processors/metricsProcessor";
import { OAuthExpiredError } from "../../errors/AuthErrors";
import type { IEsiService } from "../../services/esi/IEsiService";
import type { EsiResponse } from "../../services/esi/esiClient";
import type { NameCacheService } from "../../services/NameCacheService";
import type { WorkerContext } from "../types";
import type { EsiRequestCache } from "./EsiRequestCache";

function throwIfCharacterAuthExpired(charId: string, results: PromiseSettledResult<unknown>[]): void {
  for (const result of results) {
    if (
      result.status === 'rejected' &&
      result.reason instanceof OAuthExpiredError &&
      result.reason.characterId === charId
    ) {
      throw result.reason;
    }
  }
}

function toEndpointResult<T>(
  settled: PromiseSettledResult<EsiResponse<T> | null>,
  label: string,
  charId: string
): EsiResponse<T> | null {
  if (settled.status === 'fulfilled') {
    return settled.value;
  }
  logger.error(`ESI Worker: Failed fetching ${label} for ${charId}`, settled.reason);
  return { status: 'Red', data: null, cached: false };
}

export async function fetchAndProcessMetrics(
  charId: string,
  charName: string | undefined,
  isMockMode: boolean,
  workerContext: WorkerContext,
  esiService: IEsiService,
  accessToken: string,
  nameCache: NameCacheService,
  cache: EsiRequestCache,
  grantedScopes?: ReadonlySet<string>
) {
  try {
    const settledResults = await Promise.allSettled([
      cache.getCharacterSkills(), cache.getWallet(), cache.getLocation(), cache.getShip(), cache.getSkillQueue(),
      cache.getClones(), cache.getFatigue(), cache.getMailLabels(), cache.getContracts(), cache.getMarketOrders()
    ]);

    throwIfCharacterAuthExpired(charId, settledResults);

    const [
      charSkillsSettled, walletSettled, locationSettled, shipSettled, skillsSettled,
      clonesSettled, fatigueSettled, mailLabelsSettled, contractsSettled, marketOrdersSettled
    ] = settledResults;

    await processMetrics({
      charId,
      charName,
      charSkillsResult: toEndpointResult(charSkillsSettled, 'character skills', charId),
      walletResult: toEndpointResult(walletSettled, 'wallet', charId),
      locationResult: toEndpointResult(locationSettled, 'location', charId),
      shipResult: toEndpointResult(shipSettled, 'ship', charId),
      skillsResult: toEndpointResult(skillsSettled, 'skill queue', charId),
      clonesResult: toEndpointResult(clonesSettled, 'clones', charId),
      fatigueResult: toEndpointResult(fatigueSettled, 'fatigue', charId),
      transactionsResult: undefined,
      mailLabelsResult: toEndpointResult(mailLabelsSettled, 'mail labels', charId),
      contractsResult: toEndpointResult(contractsSettled, 'contracts', charId),
      marketOrdersResult: toEndpointResult(marketOrdersSettled, 'market orders', charId),
      isMockMode,
      postMessage: (msg) => workerContext.postMessage(msg),
      esiService,
      accessToken,
      nameCache,
      ...(grantedScopes !== undefined ? { grantedScopes } : {}),
    });
  } catch (err) {
    logger.error(`ESI Worker: Error processing metrics for ${charId}`, err);
    if (!(err instanceof OAuthExpiredError && err.characterId === charId)) {
      workerContext.postMessage({
        type: "ESI_METRICS_UPDATE",
        payload: {
          characterId: charId,
          isk: undefined,
          walletStatus: "Red",
          locationStatus: "Red",
          mailStatus: "Red",
          cloneStatus: "Red",
        },
      });
    }
    throw err;
  }
}
