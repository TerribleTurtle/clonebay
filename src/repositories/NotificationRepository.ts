import { get, set, del } from "idb-keyval";
import { z } from "zod";
import { StorageError } from "../auth/AuthRepository";
import { EsiNotificationSchema, type EsiNotification } from "../schemas/esi";
import { logger } from "../utils/logger";

const NotificationListSchema = z.array(EsiNotificationSchema);

const getStoreKey = (characterId: string) => `eve_notifications_${characterId}`;

export async function saveCharacterNotifications(
  characterId: string,
  notifications: EsiNotification[]
): Promise<void> {
  try {
    await set(getStoreKey(characterId), notifications);
  } catch (error) {
    logger.error(`Failed to save notifications for character ${characterId} in storage`, error);
    throw new StorageError(`Failed to save notifications for character ${characterId} in storage`, error);
  }
}

export async function getCharacterNotifications(characterId: string): Promise<EsiNotification[]> {
  let data: unknown;
  try {
    data = await get<unknown>(getStoreKey(characterId));
  } catch (error) {
    logger.error(`Failed to get notifications for character ${characterId} from storage`, error);
    throw new StorageError(`Failed to get notifications for character ${characterId} from storage`, error);
  }
  if (data === undefined) {
    return [];
  }
  const parsed = NotificationListSchema.safeParse(data);
  if (!parsed.success) {
    logger.error(`Invalid notifications payload for character ${characterId} in storage`, parsed.error);
    throw new StorageError(
      `Invalid notifications payload for character ${characterId} in storage`,
      parsed.error
    );
  }
  return parsed.data;
}

export async function deleteCharacterNotifications(characterId: string): Promise<void> {
  try {
    await del(getStoreKey(characterId));
  } catch (error) {
    logger.error(`Failed to delete notifications for character ${characterId} from storage`, error);
    throw new StorageError(`Failed to delete notifications for character ${characterId} from storage`, error);
  }
}
