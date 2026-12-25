import { addOrUpdateCharacter, getAuthDictionary } from "@/auth/AuthRepository";
import { withCharacterRefreshLock } from "@/auth/tokenRefresh";
import { getPkceState, getCodeVerifier, clearPkceData } from "@/utils/PkceStorage";
import { exchangeCodeForToken } from "@/services/esi/ssoClient";
import { CsrfError, SessionDataError, SsoError } from "@/errors/AuthErrors";
import { ENV } from "@/config/env";
import {
  DEFAULT_ESI_SCOPES,
  mergeScopes,
  parseScopePackIds,
  resolveScopesForPacks,
  type ScopePackId,
} from "@/config/scopePacks";
import { generateRandomString, generateCodeChallenge } from "@/auth/pkce";
import { buildEsiAuthUrl, extractJwtScopes } from "@/auth/esiAuth";
import { setPkceState, setCodeVerifier } from "@/utils/PkceStorage";
import { useBoundStore } from "@/store/useBoundStore";
import { StatePersistenceService } from "@/services/StatePersistenceService";
import { logger } from "@/utils/logger";

export interface StartLoginOptions {
  packs?: readonly ScopePackId[];
  characterId?: string;
  additionalScopes?: readonly string[];
}

function readStartLoginOptionsFromLocation(): StartLoginOptions {
  if (typeof window === "undefined" || typeof window.location?.search !== "string") {
    return {};
  }
  const params = new URLSearchParams(window.location.search);
  const packs = parseScopePackIds(params.get("packs"));
  const characterId = params.get("characterId")?.trim() || undefined;
  return {
    ...(packs.length > 0 ? { packs } : {}),
    ...(characterId ? { characterId } : {}),
  };
}

async function resolveExistingCharacterScopes(characterId: string): Promise<string[]> {
  try {
    const authDict = await getAuthDictionary();
    const existing = authDict[characterId];
    if (!existing) return [];
    if (existing.scopes !== undefined) {
      return existing.scopes;
    }
    return extractJwtScopes(existing.accessToken) ?? [];
  } catch (err) {
    logger.error(`Failed to read existing scopes for character ${characterId}`, err);
    return [];
  }
}
function scrubCallbackUrl(): void {
  if (typeof window !== "undefined" && typeof window.history?.replaceState === "function") {
    window.history.replaceState(null, "", window.location.pathname);
  }
}

export class AuthService {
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

      const { accessToken, refreshToken, characterId, characterName, scopes } = await exchangeCodeForToken(
        code,
        codeVerifier,
        clientId,
        redirectUri
      );

      if (StatePersistenceService.getWipeEpoch() !== wipeEpochAtStart) {
        throw new SessionDataError("Session was wiped during authentication. Please sign in again.");
      }

      // Store in IndexedDB dictionary under per-character refresh lock
      await withCharacterRefreshLock(characterId, async () => {
        if (StatePersistenceService.getWipeEpoch() !== wipeEpochAtStart) {
          throw new SessionDataError("Session was wiped during authentication. Please sign in again.");
        }

        await addOrUpdateCharacter(characterId, {
          accessToken,
          refreshToken,
          characterName,
          ...(scopes !== undefined ? { scopes } : {}),
        });

        if (useBoundStore.getState().characters[characterId]) {
          useBoundStore.getState().updateCharacterStatus(characterId, {
            authExpired: false,
            ...(scopes !== undefined ? { grantedScopes: scopes } : {}),
          });
        }
      });
    } finally {
      // Clean up session storage regardless of success or failure
      clearPkceData();
    }
  }
  static async startLogin(options?: StartLoginOptions): Promise<void> {
    const clientId = ENV.NEXT_PUBLIC_EVE_CLIENT_ID;
    const redirectUri = ENV.NEXT_PUBLIC_EVE_CALLBACK_URL || `${window.location.origin}/auth/callback`;
    const resolvedOptions = options ?? readStartLoginOptionsFromLocation();

    const existingScopes = resolvedOptions.characterId
      ? await resolveExistingCharacterScopes(resolvedOptions.characterId)
      : [];
    const requestedPackScopes =
      resolvedOptions.packs && resolvedOptions.packs.length > 0
        ? resolveScopesForPacks(resolvedOptions.packs)
        : [];
    const requestedScopes = mergeScopes(
      DEFAULT_ESI_SCOPES,
      existingScopes,
      requestedPackScopes,
      resolvedOptions.additionalScopes
    );

    const STATE_LENGTH = 16;
    const CODE_VERIFIER_LENGTH = 32;
    const state = generateRandomString(STATE_LENGTH);
    const codeVerifier = generateRandomString(CODE_VERIFIER_LENGTH);
    const codeChallenge = await generateCodeChallenge(codeVerifier);

    setPkceState(state);
    setCodeVerifier(codeVerifier);

    const authUrl = buildEsiAuthUrl(redirectUri, clientId, state, codeChallenge, requestedScopes);
    window.location.href = authUrl;
  }
}
