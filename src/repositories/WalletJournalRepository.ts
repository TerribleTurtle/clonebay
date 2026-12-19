import { get, set, del } from "idb-keyval";
import { StorageError } from "../auth/AuthRepository";
import { EsiWalletJournalSchema, type EsiWalletJournalEntry } from "../schemas/esi";
import { logger } from "../utils/logger";

const getStoreKey = (characterId: string) => `eve_wallet_journal_${characterId}`;

export async function saveCharacterWalletJournal(
  characterId: string,
  entries: EsiWalletJournalEntry[]
): Promise<void> {
  try {
    await set(getStoreKey(characterId), entries);
  } catch (error) {
    logger.error(`Failed to save wallet journal for character ${characterId} in storage`, error);
    throw new StorageError(`Failed to save wallet journal for character ${characterId} in storage`, error);
  }
}

export async function getCharacterWalletJournal(characterId: string): Promise<EsiWalletJournalEntry[]> {
  let data: unknown;
  try {
    data = await get<unknown>(getStoreKey(characterId));
  } catch (error) {
    logger.error(`Failed to get wallet journal for character ${characterId} from storage`, error);
    throw new StorageError(`Failed to get wallet journal for character ${characterId} from storage`, error);
  }
  if (data === undefined) {
    return [];
  }
  const parsed = EsiWalletJournalSchema.safeParse(data);
  if (!parsed.success) {
    logger.error(`Invalid wallet journal payload for character ${characterId} in storage`, parsed.error);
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
