import { get, set, del } from "idb-keyval";
import { StorageError } from "../auth/AuthRepository";
import { EsiWalletJournalSchema, type EsiWalletJournalEntry } from "../schemas/esi";
import { logger } from "../utils/logger";

export const MAX_STORED_WALLET_JOURNAL_ENTRIES = 200;

const getStoreKey = (characterId: string) => `eve_wallet_journal_${characterId}`;

export async function saveCharacterWalletJournal(
  characterId: string,
  entries: EsiWalletJournalEntry[]
): Promise<void> {
  try {
    const bounded =
      entries.length > MAX_STORED_WALLET_JOURNAL_ENTRIES
        ? [...entries]
            .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
            .slice(0, MAX_STORED_WALLET_JOURNAL_ENTRIES)
        : entries;
    await set(getStoreKey(characterId), bounded);
  } catch (error) {
    logger.error(`Failed to save wallet journal for character ${characterId} in storage`, error);
    throw new StorageError(`Failed to save wallet journal for character ${characterId} in storage`, error);
  }
}

export async function getCharacterWalletJournal(characterId: string): Promise<EsiWalletJournalEntry[]> {
  let data: unknown;
  const key = getStoreKey(characterId);
  try {
    data = await get<unknown>(key);
  } catch (error) {
    logger.error(`Failed to get wallet journal for character ${characterId} from storage`, error);
    throw new StorageError(`Failed to get wallet journal for character ${characterId} from storage`, error);
  }
  if (data === undefined) {
    return [];
  }
  const parsed = EsiWalletJournalSchema.safeParse(data);
  if (!parsed.success) {
    logger.error(`Invalid wallet journal payload for character ${characterId} in storage; evicting key`, parsed.error);
    await del(key).catch((delErr: unknown) => {
      logger.error(`Failed to evict corrupted wallet journal key for ${characterId}`, delErr);
    });
    throw new StorageError(
      `Invalid wallet journal payload for character ${characterId} in storage`,
      parsed.error
    );
  }
  return parsed.data;
}

export async function deleteCharacterWalletJournal(characterId: string): Promise<void> {
  try {
    await del(getStoreKey(characterId));
  } catch (error) {
    logger.error(`Failed to delete wallet journal for character ${characterId} from storage`, error);
    throw new StorageError(`Failed to delete wallet journal for character ${characterId} from storage`, error);
  }
}
