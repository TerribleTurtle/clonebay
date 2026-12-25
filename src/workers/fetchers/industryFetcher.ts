import { ESI_SCOPE, hasGrantedScope } from "../../config/scopePacks";
import { logger } from "../../utils/logger";
import { processIndustry } from "../processors/industryProcessor";
import { OAuthExpiredError } from "../../errors/AuthErrors";
import type { NameCacheService } from "../../services/NameCacheService";
import type { WorkerContext } from "../types";
import type { EsiRequestCache } from "./EsiRequestCache";

export async function fetchAndProcessIndustry(
  charId: string,
  workerContext: WorkerContext,
  nameCache: NameCacheService,
  cache: EsiRequestCache,
  grantedScopes?: ReadonlySet<string>
) {
  if (
    !hasGrantedScope(grantedScopes, ESI_SCOPE.READ_INDUSTRY_JOBS) ||
    !hasGrantedScope(grantedScopes, ESI_SCOPE.READ_SKILLS)
  ) {
    workerContext.postMessage({ type: "ESI_DATA_UPDATE", payload: { characterId: charId, dataType: "industry", status: "Offline", data: null } });
    return;
  }
  try {
    const getVal = <T>(result: PromiseSettledResult<T>) => result.status === 'fulfilled' ? result.value : null;
    const settledResults = await Promise.allSettled([cache.getIndustryJobs(), cache.getCharacterSkills()]);
    for (const result of settledResults) {
      if (
        result.status === 'rejected' &&
        result.reason instanceof OAuthExpiredError &&
        result.reason.characterId === charId
      ) {
        throw result.reason;
      }
    }
    const [industrySettled, charSkillsSettled] = settledResults;
    await processIndustry(charId, getVal(industrySettled), getVal(charSkillsSettled), nameCache, (msg) => workerContext.postMessage(msg));
  } catch (err) {
    logger.error(`ESI Worker: Error processing industry for ${charId}`, err);
    workerContext.postMessage({ type: "ESI_DATA_UPDATE", payload: { characterId: charId, dataType: "industry", status: "Red", data: null } });
    throw err;
  }
}
