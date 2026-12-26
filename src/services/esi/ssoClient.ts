import { EveSsoTokenResponseSchema } from "@/schemas/auth";
import { decodeAndValidateEveSsoJwt, parseServerDateMs } from "../../auth/esiAuth";
import { logger } from "../../utils/logger";
import { HttpClient } from "../../utils/http/httpClient";
import { updateClockDrift } from "./esiRateLimit";

const HTTP_STATUS_OK = 200;
const SSO_TOKEN_EXCHANGE_TIMEOUT_MS = 15_000;

export interface TokenExchangeResult {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  characterId: string;
  characterName: string;
  scopes?: string[];
}

export async function exchangeCodeForToken(
  code: string,
  codeVerifier: string,
  clientId: string,
  redirectUri: string
): Promise<TokenExchangeResult> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), SSO_TOKEN_EXCHANGE_TIMEOUT_MS);

  let response;
  try {
    const client = new HttpClient();
    response = await client.request({
      url: "https://login.eveonline.com/v2/oauth/token",
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: clientId,
        code: code,
        code_verifier: codeVerifier,
        redirect_uri: redirectUri,
      }),
      signal: controller.signal,
      context: {}
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      logger.error("Invalid JSON response from EVE SSO token endpoint");
      throw new Error("Invalid JSON response from EVE SSO token endpoint.");
    }
    logger.error("Network error exchanging code for token", error);
    throw new Error(`Network error exchanging code for token: ${error}`);
  } finally {
    clearTimeout(timeoutId);
  }

  if (response.status !== HTTP_STATUS_OK) {
    throw new Error(`Failed to fetch token: HTTP ${response.status}`);
  }

  const tokenData = await EveSsoTokenResponseSchema.parseAsync(response.data);
  const serverDateMs = parseServerDateMs(response.headers.get("date"));
  const { characterId, characterName, scopes, derivedServerNowMs } =
    await decodeAndValidateEveSsoJwt(tokenData.access_token, clientId, {
      ...(serverDateMs !== undefined
        ? { referenceNowMs: serverDateMs }
        : { tokenResponseExpiresInSec: tokenData.expires_in }),
    });
  if (derivedServerNowMs !== undefined) {
    updateClockDrift(new Date(derivedServerNowMs).toUTCString());
  }

  return {
    accessToken: tokenData.access_token,
    refreshToken: tokenData.refresh_token,
    expiresIn: tokenData.expires_in,
    characterId,
    characterName,
    scopes,
  };
}
