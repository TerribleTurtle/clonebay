import { type CharacterAuth, getAuthDictionary, StorageError, updateExistingCharacter } from './AuthRepository';
import {
  ExpiredAccessTokenWithRotatedRefreshError,
  fetchNewToken,
  JwtExpiredError,
} from './esiAuth';
import { OAuthExpiredError } from '../errors/AuthErrors';

const REFRESH_TIMEOUT_MS = 15000;
const HTTP_STATUS_BAD_REQUEST = 400;
const HTTP_STATUS_UNAUTHORIZED = 401;
const LOCK_PREFIX = 'eve_oauth_refresh:';
const REFRESH_TIMEOUT_MESSAGE = 'Refresh token request timed out';

export interface RefreshAccessTokenResult {
  accessToken: string;
  fromNetwork: boolean;
}

interface InFlightRefresh {
  promise: Promise<RefreshAccessTokenResult>;
  forceRefresh: boolean;
  didFetchNetwork: boolean;
  failedTokens: Set<string>;
}

class RefreshAbortedError extends Error {
  constructor() {
    super(REFRESH_TIMEOUT_MESSAGE);
    this.name = 'RefreshAbortedError';
  }
}

const refreshPromises: Record<string, InFlightRefresh> = {};

function assertNotAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new RefreshAbortedError();
  }
}

export async function withCharacterRefreshLock<T>(
  characterId: string,
  fn: () => Promise<T>,
  signal?: AbortSignal
): Promise<T> {
  const runGuarded = async (): Promise<T> => {
    assertNotAborted(signal);
    return await fn();
  };
  if (typeof navigator !== 'undefined' && navigator.locks?.request) {
    const lockName = `${LOCK_PREFIX}${characterId}`;
    if (signal !== undefined) {
      return await navigator.locks.request(lockName, { signal }, runGuarded);
    }
    return await navigator.locks.request(lockName, runGuarded);
  }
  return await runGuarded();
}

async function readCharacterAuth(characterId: string, signal: AbortSignal): Promise<CharacterAuth> {
  const authDict = await getAuthDictionary();
  assertNotAborted(signal);
  const auth = authDict[characterId];
  if (!auth) {
    throw new OAuthExpiredError(characterId, `No auth data found for character ${characterId}`);
  }
  return auth;
}

async function persistRefreshedTokens(
  characterId: string,
  expectedRefreshToken: string,
  accessToken: string,
  refreshToken?: string,
  scopes?: string[],
  signal?: AbortSignal
): Promise<RefreshAccessTokenResult> {
  assertNotAborted(signal);
  let casMatched = false;
  let updated;
  try {
    updated = await updateExistingCharacter(characterId, (current) => {
      assertNotAborted(signal);
      if (current.refreshToken !== expectedRefreshToken) {
        casMatched = false;
        return current;
      }
      casMatched = true;
      return {
        ...current,
        accessToken,
        refreshToken: refreshToken ?? current.refreshToken,
        ...(scopes !== undefined ? { scopes } : {}),
      };
    });
  } catch (error) {
    if (error instanceof StorageError && error.originalError instanceof RefreshAbortedError) {
      throw error.originalError;
    }
    throw error;
  }
  if (!updated) {
    throw new OAuthExpiredError(characterId, `No auth data found for character ${characterId}`);
  }
  return { accessToken: updated.accessToken, fromNetwork: casMatched };
}

async function persistRotatedRefreshTokenOnly(
  characterId: string,
  expectedRefreshToken: string,
  rotatedRefreshToken: string,
  signal?: AbortSignal
): Promise<void> {
  assertNotAborted(signal);
  try {
    await updateExistingCharacter(characterId, (current) => {
      assertNotAborted(signal);
      if (current.refreshToken !== expectedRefreshToken) {
        return current;
      }
      return {
        ...current,
        refreshToken: rotatedRefreshToken,
      };
    });
  } catch (error) {
    if (error instanceof StorageError && error.originalError instanceof RefreshAbortedError) {
      throw error.originalError;
    }
    throw error;
  }
}

async function fetchAndPersistRefresh(
  characterId: string,
  refreshTokenToUse: string,
  signal: AbortSignal,
  referenceNowMs?: number
): Promise<RefreshAccessTokenResult> {
  try {
    const { accessToken, refreshToken, scopes } = await fetchNewToken(
      characterId,
      refreshTokenToUse,
      signal,
      referenceNowMs
    );
    return await persistRefreshedTokens(
      characterId,
      refreshTokenToUse,
      accessToken,
      refreshToken,
      scopes,
      signal
    );
  } catch (error) {
    if (error instanceof ExpiredAccessTokenWithRotatedRefreshError) {
      await persistRotatedRefreshTokenOnly(
        characterId,
        refreshTokenToUse,
        error.rotatedRefreshToken,
        signal
      );
      throw new JwtExpiredError(error.message);
    }
    throw error;
  }
}

async function executeRefresh(
  characterId: string,
  entry: InFlightRefresh,
  signal: AbortSignal,
  referenceNowMs?: number
): Promise<RefreshAccessTokenResult> {
  const auth = await readCharacterAuth(characterId, signal);
  if (!entry.forceRefresh && !entry.failedTokens.has(auth.accessToken)) {
    return { accessToken: auth.accessToken, fromNetwork: false };
  }

  const initialAccessToken = auth.accessToken;
  const usedRefreshToken = auth.refreshToken;
  entry.didFetchNetwork = true;

  try {
    return await fetchAndPersistRefresh(characterId, usedRefreshToken, signal, referenceNowMs);
  } catch (error) {
    assertNotAborted(signal);
    const isRotationCandidate =
      error instanceof OAuthExpiredError &&
      (error.status === HTTP_STATUS_BAD_REQUEST || error.status === HTTP_STATUS_UNAUTHORIZED);
    if (isRotationCandidate) {
      const latestAuth = await readCharacterAuth(characterId, signal);
      if (latestAuth.refreshToken !== usedRefreshToken) {
        if (latestAuth.accessToken !== initialAccessToken && !entry.failedTokens.has(latestAuth.accessToken)) {
          return { accessToken: latestAuth.accessToken, fromNetwork: false };
        }
        return await fetchAndPersistRefresh(
          characterId,
          latestAuth.refreshToken,
          signal,
          referenceNowMs
        );
      }
    }
    throw error;
  }
}

export async function refreshAccessTokenWithMetadata(
  characterId: string,
  failedAccessToken?: string,
  referenceNowMs?: number
): Promise<RefreshAccessTokenResult> {
  const existing = refreshPromises[characterId];
  if (existing) {
    if (failedAccessToken === undefined) {
      existing.forceRefresh = true;
    } else {
      existing.failedTokens.add(failedAccessToken);
    }
    const sharedResult = await existing.promise;
    if (
      (failedAccessToken === undefined && !existing.didFetchNetwork) ||
      (failedAccessToken !== undefined && sharedResult.accessToken === failedAccessToken)
    ) {
      return refreshAccessTokenWithMetadata(characterId, failedAccessToken, referenceNowMs);
    }
    return sharedResult;
  }

  const entry: InFlightRefresh = {
    promise: Promise.resolve({ accessToken: '', fromNetwork: false }),
    forceRefresh: failedAccessToken === undefined,
    didFetchNetwork: false,
    failedTokens:
      failedAccessToken !== undefined ? new Set([failedAccessToken]) : new Set<string>(),
  };

  const abortController = new AbortController();
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const timeoutTask = new Promise<RefreshAccessTokenResult>((_, reject) => {
    timeoutId = setTimeout(() => {
      abortController.abort(new RefreshAbortedError());
      reject(new Error(REFRESH_TIMEOUT_MESSAGE));
    }, REFRESH_TIMEOUT_MS);
  });

  const lockTask = withCharacterRefreshLock(
    characterId,
    () => executeRefresh(characterId, entry, abortController.signal, referenceNowMs),
    abortController.signal
  );

  const currentPromise = Promise.race([lockTask, timeoutTask]).finally(() => {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
    if (refreshPromises[characterId]?.promise === currentPromise) {
      delete refreshPromises[characterId];
    }
  });

  entry.promise = currentPromise;
  refreshPromises[characterId] = entry;
  return currentPromise;
}

export async function refreshAccessToken(
  characterId: string,
  failedAccessToken?: string,
  referenceNowMs?: number
): Promise<string> {
  const result = await refreshAccessTokenWithMetadata(
    characterId,
    failedAccessToken,
    referenceNowMs
  );
  return result.accessToken;
}
