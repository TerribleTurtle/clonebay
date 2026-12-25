import { addOrUpdateCharacter } from "@/auth/AuthRepository";
import { withCharacterRefreshLock } from "@/auth/tokenRefresh";
import { getPkceState, getCodeVerifier, clearPkceData } from "@/utils/PkceStorage";
import { exchangeCodeForToken } from "@/services/esi/ssoClient";
import { CsrfError, SessionDataError, SsoError } from "@/errors/AuthErrors";
import { ENV } from "@/config/env";
import { generateRandomString, generateCodeChallenge } from "@/auth/pkce";
import { buildEsiAuthUrl } from "@/auth/esiAuth";
import { setPkceState, setCodeVerifier } from "@/utils/PkceStorage";
import { useBoundStore } from "@/store/useBoundStore";
import { StatePersistenceService } from "@/services/StatePersistenceService";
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

      const { accessToken, refreshToken, characterId, characterName } = await exchangeCodeForToken(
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
        });

        if (useBoundStore.getState().characters[characterId]) {
          useBoundStore.getState().updateCharacterStatus(characterId, { authExpired: false });
        }
      });
    } finally {
      // Clean up session storage regardless of success or failure
      clearPkceData();
    }
  }
  static async startLogin(): Promise<void> {
    const clientId = ENV.NEXT_PUBLIC_EVE_CLIENT_ID;
    const redirectUri = ENV.NEXT_PUBLIC_EVE_CALLBACK_URL || `${window.location.origin}/auth/callback`;

    const STATE_LENGTH = 16;
    const CODE_VERIFIER_LENGTH = 32;
    const state = generateRandomString(STATE_LENGTH);
    const codeVerifier = generateRandomString(CODE_VERIFIER_LENGTH);
    const codeChallenge = await generateCodeChallenge(codeVerifier);

    setPkceState(state);
    setCodeVerifier(codeVerifier);

    const authUrl = buildEsiAuthUrl(redirectUri, clientId, state, codeChallenge);
    window.location.href = authUrl;
  }
}
