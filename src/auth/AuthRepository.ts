import { get, update, clear as idbClear } from "idb-keyval";
import {
  AuthDictionarySchema,
  CharacterAuthSchema,
  type AuthDictionary,
  type CharacterAuth,
} from "../schemas/auth";
import { logger } from "../utils/logger";

export type { AuthDictionary, CharacterAuth };

export class StorageError extends Error {
  constructor(message: string, public originalError?: unknown) {
    super(message);
    this.name = 'StorageError';
  }
}

const AUTH_STORE_KEY = "eve_auth_tokens";

class MissingCharacterAbort extends Error {
  constructor() {
    super("Character no longer exists in auth dictionary");
    this.name = "MissingCharacterAbort";
  }
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }
  const proto: unknown = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

/**
 * Retrieves the full dictionary of authenticated characters.
 */
export async function getAuthDictionary(): Promise<AuthDictionary> {
  let data: unknown;
  try {
    data = await get<unknown>(AUTH_STORE_KEY);
  } catch (error) {
    logger.error("Failed to get auth dictionary from storage", error);
    throw new StorageError("Failed to get auth dictionary from storage", error);
  }

  if (data === undefined) {
    return {};
  }

  const parsed = AuthDictionarySchema.safeParse(data);
  if (!parsed.success) {
    logger.error("Invalid auth dictionary payload in storage", parsed.error);
    throw new StorageError("Invalid auth dictionary payload in storage", parsed.error);
  }
  return parsed.data;
}

/**
 * Overwrites the entire auth dictionary.
 */
export async function setAuthDictionary(dict: AuthDictionary): Promise<void> {
  const parsed = AuthDictionarySchema.safeParse(dict);
  if (!parsed.success) {
    logger.error("Invalid auth dictionary passed to setAuthDictionary", parsed.error);
    throw new StorageError("Invalid auth dictionary payload", parsed.error);
  }
  try {
    await update<AuthDictionary>(AUTH_STORE_KEY, () => parsed.data);
  } catch (error) {
    logger.error("Failed to set auth dictionary in storage", error);
    throw new StorageError("Failed to set auth dictionary in storage", error);
  }
}

/**
 * Adds or updates a specific character in the dictionary.
 */
export async function addOrUpdateCharacter(
  characterId: string,
  authData: CharacterAuth
): Promise<void> {
  const parsedAuth = CharacterAuthSchema.safeParse(authData);
  if (!parsedAuth.success) {
    logger.error(`Invalid auth payload for character ${characterId}`, parsedAuth.error);
    throw new StorageError(`Invalid auth payload for character ${characterId}`, parsedAuth.error);
  }
  try {
    await update<unknown>(AUTH_STORE_KEY, (val) => {
      if (val === undefined) {
        return { [characterId]: parsedAuth.data };
      }
      const parsedDict = AuthDictionarySchema.safeParse(val);
      if (!parsedDict.success) {
        throw new StorageError("Invalid auth dictionary payload in storage", parsedDict.error);
      }
      return {
        ...parsedDict.data,
        [characterId]: parsedAuth.data,
      };
    });
  } catch (error) {
    logger.error(`Failed to add or update character ${characterId} in storage`, error);
    if (error instanceof StorageError) {
      throw error;
    }
    throw new StorageError(`Failed to add or update character ${characterId} in storage`, error);
  }
}

/**
 * Updates an existing character's auth record inside IndexedDB only when the entry still exists.
 * Prevents resurrecting removed or wiped pilots during an in-flight token refresh.
 */
export async function updateExistingCharacter(
  characterId: string,
  updater: (current: CharacterAuth) => CharacterAuth
): Promise<CharacterAuth | null> {
  try {
    let updatedAuth: CharacterAuth | null = null;
    await update<unknown>(AUTH_STORE_KEY, (val) => {
      if (val === undefined) {
        throw new MissingCharacterAbort();
      }
      const parsedDict = AuthDictionarySchema.safeParse(val);
      if (!parsedDict.success) {
        throw new StorageError("Invalid auth dictionary payload in storage", parsedDict.error);
      }
      const existing = parsedDict.data[characterId];
      if (!existing) {
        throw new MissingCharacterAbort();
      }
      const nextAuth = updater(existing);
      const parsedNext = CharacterAuthSchema.safeParse(nextAuth);
      if (!parsedNext.success) {
        throw new StorageError(`Invalid updated auth payload for character ${characterId}`, parsedNext.error);
      }
      updatedAuth = parsedNext.data;
      return {
        ...parsedDict.data,
        [characterId]: parsedNext.data,
      };
    });
    return updatedAuth;
  } catch (error) {
    if (error instanceof MissingCharacterAbort) {
      return null;
    }
    logger.error(`Failed to update character ${characterId} in storage`, error);
    if (error instanceof StorageError) {
      throw error;
    }
    throw new StorageError(`Failed to update character ${characterId} in storage`, error);
  }
}

/**
 * Removes a character from the auth dictionary.
 */
export async function removeCharacter(characterId: string): Promise<void> {
  try {
    await update<unknown>(AUTH_STORE_KEY, (val) => {
      if (val === undefined) {
        throw new MissingCharacterAbort();
      }
      if (!isPlainRecord(val)) {
        throw new StorageError("Invalid auth dictionary payload in storage");
      }
      const candidate = Object.fromEntries(
        Object.entries(val).filter(([key]) => key !== characterId)
      );
      const parsedRemaining = AuthDictionarySchema.safeParse(candidate);
      if (!parsedRemaining.success) {
        throw new StorageError(
          "Invalid auth dictionary payload in storage",
          parsedRemaining.error
        );
      }
      return parsedRemaining.data;
    });
  } catch (error) {
    if (error instanceof MissingCharacterAbort) {
      return;
    }
    logger.error(`Failed to remove character ${characterId} from storage`, error);
    if (error instanceof StorageError) {
      throw error;
    }
    throw new StorageError(`Failed to remove character ${characterId} from storage`, error);
  }
}


/**
 * Clears all auth data from IndexedDB.
 */
export async function clearAuthDictionary(): Promise<void> {
  try {
    await idbClear();
  } catch (error) {
    throw new StorageError("Failed to clear auth dictionary from storage", error);
  }
}
