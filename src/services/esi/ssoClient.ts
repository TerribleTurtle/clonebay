import { EveSsoTokenResponseSchema } from "@/schemas/auth";
import { decodeAndValidateEveSsoJwt } from "../../auth/esiAuth";
import { logger } from "../../utils/logger";
import { HttpClient } from "../../utils/http/httpClient";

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
  const { characterId, characterName, scopes } = await decodeAndValidateEveSsoJwt(
    tokenData.access_token,
    clientId
  );

  return {
    accessToken: tokenData.access_token,
    refreshToken: tokenData.refresh_token,
    expiresIn: tokenData.expires_in,
    characterId,
    characterName,
    scopes,
  };
}
