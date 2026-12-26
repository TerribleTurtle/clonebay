import { ESI_SCOPE, hasGrantedScope } from "../../config/scopePacks";
import { OAuthExpiredError } from "../../errors/AuthErrors";
import { logger } from "../../utils/logger";
import { processNotifications } from "../processors/notificationProcessor";
import { saveCharacterNotifications } from "../../repositories/NotificationRepository";
import type { IEsiService } from "../../services/esi/IEsiService";
import type { NameCacheService } from "../../services/NameCacheService";
import type { WorkerContext } from "../types";
import type { EsiRequestCache } from "./EsiRequestCache";

export async function fetchAndProcessNotifications(
  charId: string,
  workerContext: WorkerContext,
  esiService: IEsiService,
  cache: EsiRequestCache,
  grantedScopes?: ReadonlySet<string>,
  nameCache?: NameCacheService
) {
  if (!hasGrantedScope(grantedScopes, ESI_SCOPE.READ_NOTIFICATIONS)) {
    workerContext.postMessage({ type: "ESI_DATA_UPDATE", payload: { characterId: charId, dataType: "war", status: "Offline" } });
    return;
  }
  try {
    const notificationsResponse = await cache.getNotifications();
    if (notificationsResponse && notificationsResponse.data) {
      await saveCharacterNotifications(charId, notificationsResponse.data);
      await processNotifications(
        charId,
        notificationsResponse.data,
        esiService,
        (msg) => workerContext.postMessage(msg),
        nameCache
      );
    } else if (notificationsResponse?.status === "Offline") {
      workerContext.postMessage({
        type: "ESI_DATA_UPDATE",
        payload: { characterId: charId, dataType: "war", status: "Offline" },
      });
    } else {
      workerContext.postMessage({
        type: "ESI_DATA_UPDATE",
        payload: { characterId: charId, dataType: "war", status: "Red" },
      });
    }
  } catch (err) {
    logger.error(`ESI Worker: Error fetching/saving notifications for ${charId}`, err);
    if (!(err instanceof OAuthExpiredError && err.characterId === charId)) {
      workerContext.postMessage({
        type: "ESI_DATA_UPDATE",
        payload: { characterId: charId, dataType: "war", status: "Red" },
      });
    }
    throw err;
  }
}
