import { logger } from "../../utils/logger";
import { processMetrics } from "../processors/metricsProcessor";
import { OAuthExpiredError } from "../../errors/AuthErrors";
import type { IEsiService } from "../../services/esi/IEsiService";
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
    const getVal = <T>(result: PromiseSettledResult<T>) => result.status === 'fulfilled' ? result.value : null;

    const settledResults = await Promise.allSettled([
      cache.getCharacterSkills(), cache.getWallet(), cache.getLocation(), cache.getShip(), cache.getSkillQueue(),
      cache.getClones(), cache.getFatigue(), cache.getTransactions(), cache.getMailLabels(), cache.getContracts(), cache.getMarketOrders()
    ]);

    throwIfCharacterAuthExpired(charId, settledResults);

    const [
      charSkillsSettled, walletSettled, locationSettled, shipSettled, skillsSettled,
      clonesSettled, fatigueSettled, transactionsSettled, mailLabelsSettled, contractsSettled, marketOrdersSettled
    ] = settledResults;

    await processMetrics({
      charId, charName, 
      charSkillsResult: getVal(charSkillsSettled), 
      walletResult: getVal(walletSettled), 
      locationResult: getVal(locationSettled), 
      shipResult: getVal(shipSettled), 
      skillsResult: getVal(skillsSettled),
      clonesResult: getVal(clonesSettled), 
      fatigueResult: getVal(fatigueSettled), 
      transactionsResult: getVal(transactionsSettled), 
      mailLabelsResult: getVal(mailLabelsSettled), 
      contractsResult: getVal(contractsSettled), 
      marketOrdersResult: getVal(marketOrdersSettled),
      isMockMode, postMessage: (msg) => workerContext.postMessage(msg), esiService, accessToken, nameCache,
      ...(grantedScopes !== undefined ? { grantedScopes } : {}),
    });
  } catch (err) {
    logger.error(`ESI Worker: Error processing metrics for ${charId}`, err);
    workerContext.postMessage({ type: "ESI_METRICS_UPDATE", payload: { characterId: charId, isk: undefined, walletStatus: "Red", locationStatus: "Red", mailStatus: "Red", cloneStatus: "Red" } });
    throw err;
  }
}
