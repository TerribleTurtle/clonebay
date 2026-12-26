import {
  addOrUpdateCharacter,
  clearAuthDictionary,
  getAuthDictionary,
  StorageError,
} from "@/auth/AuthRepository";
import { withCharacterRefreshLock } from "@/auth/tokenRefresh";
import {
  getPkceState,
  getCodeVerifier,
  clearPkceData,
  getPendingAuthTarget,
  setPendingAuthTarget,
  setAuthFeedback,
  setPkceState,
  setCodeVerifier,
} from "@/utils/PkceStorage";
import { exchangeCodeForToken } from "@/services/esi/ssoClient";
import { CsrfError, SessionDataError, SsoError } from "@/errors/AuthErrors";
import { ENV } from "@/config/env";
import {
  DEFAULT_ESI_SCOPES,
  isPackGranted,
  mergeScopes,
  parseScopePackIds,
  resolveScopesForPacks,
  SCOPE_PACKS,
  type ScopePackId,
} from "@/config/scopePacks";
import { generateRandomString, generateCodeChallenge } from "@/auth/pkce";
import { buildEsiAuthUrl, extractJwtScopes } from "@/auth/esiAuth";
import { useBoundStore } from "@/store/useBoundStore";
import { useSettingsStore } from "@/store/useSettingsStore";
import { StatePersistenceService } from "@/services/StatePersistenceService";
import { WorkerService } from "@/services/WorkerService";
import { safeLocalStorage } from "@/utils/storageAdapter";
import { logger } from "@/utils/logger";

export interface StartLoginOptions {
  packs?: readonly ScopePackId[];
  characterId?: string;
  additionalScopes?: readonly string[];
  replaceScopes?: boolean;
  isScopeUpdate?: boolean;
}

export interface PendingReauthContext {
  characterId: string;
  characterName: string;
  grantedPacks: ScopePackId[];
}

const NUMERIC_CHARACTER_ID_REGEX = /^\d+$/;

function readStartLoginOptionsFromLocation(): StartLoginOptions {
  if (typeof window === "undefined" || typeof window.location?.search !== "string") {
    return {};
  }
  const params = new URLSearchParams(window.location.search);
  const packs = parseScopePackIds(params.get("packs"));
  const rawCharacterId = params.get("characterId")?.trim();
  const characterId =
    rawCharacterId && NUMERIC_CHARACTER_ID_REGEX.test(rawCharacterId)
      ? rawCharacterId
      : undefined;
  return {
    ...(packs.length > 0 ? { packs } : {}),
    ...(characterId ? { characterId } : {}),
  };
}

async function resolveExistingCharacterContext(
  characterId: string
): Promise<{ scopes: string[]; characterName?: string }> {
  const storeName = useSettingsStore.getState().isMockMode
    ? undefined
    : useBoundStore.getState().characters[characterId]?.name;
  try {
    const authDict = await getAuthDictionary();
    const existing = authDict[characterId];
    if (!existing) {
      return { scopes: [], ...(storeName ? { characterName: storeName } : {}) };
    }
    const resolvedName = existing.characterName || storeName;
    const scopes =
      existing.scopes !== undefined
        ? existing.scopes
        : (extractJwtScopes(existing.accessToken) ?? []);
    return { scopes, ...(resolvedName ? { characterName: resolvedName } : {}) };
  } catch (err) {
    logger.error(`Failed to read existing scopes for character ${characterId}`, err);
    if (err instanceof StorageError) {
      throw err;
    }
    return { scopes: [], ...(storeName ? { characterName: storeName } : {}) };
  }
}
function scrubCallbackUrl(): void {
  if (typeof window !== "undefined" && typeof window.history?.replaceState === "function") {
    window.history.replaceState(null, "", window.location.pathname);
  }
}

export class AuthService {
  static isStorageError(error: unknown): boolean {
    return error instanceof StorageError;
  }

  static async resetCorruptedAuthStorage(): Promise<void> {
    StatePersistenceService.bumpWipeEpoch();
    WorkerService.getManager().stop();
    clearPkceData();
    await clearAuthDictionary();
    if (!useSettingsStore.getState().isMockMode) {
      const boundState = useBoundStore.getState();
      const charIds = Object.keys(boundState.characters);
      for (const charId of charIds) {
        boundState.updateCharacterStatus(charId, { authExpired: true });
      }
      if (charIds.length > 0) {
        StatePersistenceService.flush();
      }
    }
  }

  /**
   * Exchanges an authorization code for an access token, verifying PKCE.
   * Throws AuthErrors on failure.
   */
  static async handleCallback(
    code: string | null,
    state: string | null,
    oauthError?: string | null,
    errorDescription?: string | null
  ): Promise<void> {
    scrubCallbackUrl();
    try {
      const savedState = getPkceState();
      const codeVerifier = getCodeVerifier();
      const pendingTarget = getPendingAuthTarget();

      if (!state || !savedState || !codeVerifier) {
        throw new SessionDataError();
      }

      if (state !== savedState) {
        throw new CsrfError();
      }

      const trimmedError = oauthError?.trim();
      const trimmedDescription = errorDescription?.trim();
      if (trimmedError) {
        throw new SsoError(
          trimmedDescription
            ? `OAuth authorization failed (${trimmedError}): ${trimmedDescription}`
            : `OAuth authorization failed: ${trimmedError}`
        );
      }
      if (!code && trimmedDescription) {
        throw new SsoError(`OAuth authorization failed: ${trimmedDescription}`);
      }

      if (!code) {
        throw new SessionDataError();
      }

      const clientId = ENV.NEXT_PUBLIC_EVE_CLIENT_ID;
      const redirectUri = ENV.NEXT_PUBLIC_EVE_CALLBACK_URL || `${window.location.origin}/auth/callback`;
      const wipeEpochAtStart = StatePersistenceService.getWipeEpoch();
      const wipeGuardKey = `clonebay-auth-inflight-${crypto.randomUUID()}`;
      const wipeGuardToken = crypto.randomUUID();
      safeLocalStorage.setItem(wipeGuardKey, wipeGuardToken);
      const hasWipeGuard = safeLocalStorage.getItem(wipeGuardKey) === wipeGuardToken;

      const isWipedSinceStart = () =>
        StatePersistenceService.getWipeEpoch() !== wipeEpochAtStart ||
        (hasWipeGuard && safeLocalStorage.getItem(wipeGuardKey) !== wipeGuardToken);

      try {
        const { accessToken, refreshToken, characterId, characterName, scopes } = await exchangeCodeForToken(
          code,
          codeVerifier,
          clientId,
          redirectUri
        );

        if (isWipedSinceStart()) {
          throw new SessionDataError("Session was wiped during authentication. Please sign in again.");
        }

        // Coordinate with per-character refresh lock and cross-tab full wipes
        await withCharacterRefreshLock(characterId, async () => {
          await StatePersistenceService.withWipeLock('shared', async () => {
            if (isWipedSinceStart()) {
              throw new SessionDataError("Session was wiped during authentication. Please sign in again.");
            }

            await addOrUpdateCharacter(characterId, {
              accessToken,
              refreshToken,
              characterName,
              ...(scopes !== undefined ? { scopes } : {}),
            });

            if (isWipedSinceStart()) {
              await clearAuthDictionary();
              throw new SessionDataError("Session was wiped during authentication. Please sign in again.");
            }

            if (!useSettingsStore.getState().isMockMode) {
              useBoundStore.getState().updateCharacterStatus(characterId, {
                name: characterName,
                authExpired: false,
                ...(scopes !== undefined ? { grantedScopes: scopes } : {}),
              });
              StatePersistenceService.flush();
              WorkerService.getManager().restartIfRunning();
            }

            if (pendingTarget && pendingTarget.characterId !== characterId) {
              setAuthFeedback({
                type: 'warning',
                title: `Authorized ${characterName}`,
                description: `${pendingTarget.characterName} still needs Re-Auth. Click Switch Account on CCP's login screen if it is on another EVE account.`,
              });
            } else if (pendingTarget) {
              setAuthFeedback({
                type: 'success',
                title: pendingTarget.hasRequestedPacks
                  ? `Updated scopes for ${characterName}`
                  : `Re-authenticated ${characterName}`,
              });
            } else {
              setAuthFeedback({
                type: 'success',
                title: `Connected ${characterName}`,
              });
            }
          });
        });
      } finally {
        safeLocalStorage.removeItem(wipeGuardKey);
      }
    } finally {
      // Clean up session storage regardless of success or failure
      clearPkceData();
    }
  }
  static async getTargetCharacterContext(
    explicitCharacterId?: string
  ): Promise<PendingReauthContext | null> {
    const queryOptions = readStartLoginOptionsFromLocation();
    const rawId = explicitCharacterId?.trim() || queryOptions.characterId;
    if (!rawId || !NUMERIC_CHARACTER_ID_REGEX.test(rawId)) {
      return null;
    }
    const existingContext = await resolveExistingCharacterContext(rawId);
    if (!existingContext.characterName) {
      return null;
    }
    const grantedPacks: ScopePackId[] = ['core'];
    for (const pack of SCOPE_PACKS) {
      if (pack.id !== 'core' && isPackGranted(existingContext.scopes, pack.id)) {
        grantedPacks.push(pack.id);
      }
    }
    return {
      characterId: rawId,
      characterName: existingContext.characterName,
      grantedPacks,
    };
  }

  static async getPendingReauthContext(): Promise<PendingReauthContext | null> {
    const queryOptions = readStartLoginOptionsFromLocation();
    if (!queryOptions.characterId || (queryOptions.packs && queryOptions.packs.length > 0)) {
      return null;
    }
    return this.getTargetCharacterContext(queryOptions.characterId);
  }

  static async startLogin(options?: StartLoginOptions): Promise<void> {
    const clientId = ENV.NEXT_PUBLIC_EVE_CLIENT_ID;
    const redirectUri = ENV.NEXT_PUBLIC_EVE_CALLBACK_URL || `${window.location.origin}/auth/callback`;
    const resolvedOptions = options ?? readStartLoginOptionsFromLocation();

    const existingContext = resolvedOptions.characterId
      ? await resolveExistingCharacterContext(resolvedOptions.characterId)
      : { scopes: [] };
    const requestedPackScopes =
      resolvedOptions.packs && resolvedOptions.packs.length > 0
        ? resolveScopesForPacks(resolvedOptions.packs)
        : [];
    const requestedScopes = resolvedOptions.replaceScopes
      ? mergeScopes(DEFAULT_ESI_SCOPES, requestedPackScopes, resolvedOptions.additionalScopes)
      : mergeScopes(
          DEFAULT_ESI_SCOPES,
          existingContext.scopes,
          requestedPackScopes,
          resolvedOptions.additionalScopes
        );

    const STATE_LENGTH = 16;
    const CODE_VERIFIER_LENGTH = 32;
    const state = generateRandomString(STATE_LENGTH);
    const codeVerifier = generateRandomString(CODE_VERIFIER_LENGTH);
    const codeChallenge = await generateCodeChallenge(codeVerifier);

    clearPkceData();
    setPkceState(state);
    setCodeVerifier(codeVerifier);
    if (getPkceState() !== state || getCodeVerifier() !== codeVerifier) {
      clearPkceData();
      throw new SessionDataError(
        "Browser blocked sessionStorage required for EVE SSO PKCE verification. Enable site storage and try again."
      );
    }
    if (resolvedOptions.characterId && existingContext.characterName) {
      setPendingAuthTarget({
        characterId: resolvedOptions.characterId,
        characterName: existingContext.characterName,
        hasRequestedPacks:
          resolvedOptions.isScopeUpdate ??
          (!resolvedOptions.replaceScopes && requestedPackScopes.length > 0),
      });
    }
    StatePersistenceService.flush();

    const authUrl = buildEsiAuthUrl(redirectUri, clientId, state, codeChallenge, requestedScopes);
    window.location.href = authUrl;
  }
}
