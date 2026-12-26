import { get, set, del } from "idb-keyval";
import { z } from "zod";
import { StorageError } from "../auth/AuthRepository";
import { EsiNotificationSchema, type EsiNotification } from "../schemas/esi";
import { logger } from "../utils/logger";

const NotificationListSchema = z.array(EsiNotificationSchema);
export const MAX_STORED_NOTIFICATIONS = 200;

const getStoreKey = (characterId: string) => `eve_notifications_${characterId}`;

export async function saveCharacterNotifications(
  characterId: string,
  notifications: EsiNotification[]
): Promise<void> {
  try {
    const bounded =
      notifications.length > MAX_STORED_NOTIFICATIONS
        ? [...notifications]
            .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
            .slice(0, MAX_STORED_NOTIFICATIONS)
        : notifications;
    await set(getStoreKey(characterId), bounded);
  } catch (error) {
    logger.error(`Failed to save notifications for character ${characterId} in storage`, error);
    throw new StorageError(`Failed to save notifications for character ${characterId} in storage`, error);
  }
}

export async function getCharacterNotifications(characterId: string): Promise<EsiNotification[]> {
  let data: unknown;
  const key = getStoreKey(characterId);
  try {
    data = await get<unknown>(key);
  } catch (error) {
    logger.error(`Failed to get notifications for character ${characterId} from storage`, error);
    throw new StorageError(`Failed to get notifications for character ${characterId} from storage`, error);
  }
  if (data === undefined) {
    return [];
  }
  const parsed = NotificationListSchema.safeParse(data);
  if (!parsed.success) {
    logger.error(`Invalid notifications payload for character ${characterId} in storage; evicting key`, parsed.error);
    await del(key).catch((delErr: unknown) => {
      logger.error(`Failed to evict corrupted notifications key for ${characterId}`, delErr);
    });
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
