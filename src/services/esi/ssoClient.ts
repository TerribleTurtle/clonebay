import {
  EveSsoTokenResponseSchema,
  EveSsoJwtPayloadSchema,
} from "@/schemas/auth";
import { logger } from "../../utils/logger";
import { HttpClient } from "../../utils/http/httpClient";

const HTTP_STATUS_OK = 200;
const EXPECTED_JWT_PARTS = 3;
const HEX_RADIX = 16;
const SLICE_LAST_TWO = -2;
const BASE64_BLOCK_SIZE = 4;
const MS_PER_SECOND = 1000;
const CHARACTER_SUB_PREFIX = "CHARACTER:EVE:";

export interface TokenExchangeResult {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  characterId: string;
  characterName: string;
}

export async function exchangeCodeForToken(
  code: string,
  codeVerifier: string,
  clientId: string,
  redirectUri: string
): Promise<TokenExchangeResult> {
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
      context: {}
    });
  } catch (error) {
    logger.error("Network error exchanging code for token", error);
    throw new Error(`Network error exchanging code for token: ${error}`);
  }

  if (response.status !== HTTP_STATUS_OK) {
    throw new Error(`Failed to fetch token: HTTP ${response.status}`);
  }

  const tokenData = await EveSsoTokenResponseSchema.parseAsync(response.data);
  
  // Decode JWT to extract character identity
  const tokenParts = tokenData.access_token.split(".");
  if (tokenParts.length !== EXPECTED_JWT_PARTS) {
    throw new Error("Invalid JWT format received from EVE SSO.");
  }

  let payloadBase64 = tokenParts[1]!.replace(/-/g, "+").replace(/_/g, "/");
  while (payloadBase64.length % BASE64_BLOCK_SIZE !== 0) {
    payloadBase64 += "=";
  }

  let payloadUnparsed;
  try {
    const payloadJson = decodeURIComponent(
      atob(payloadBase64)
        .split("")
        .map((c) => "%" + ("00" + c.charCodeAt(0).toString(HEX_RADIX)).slice(SLICE_LAST_TWO))
        .join("")
    );
    // eslint-disable-next-line no-restricted-syntax
    payloadUnparsed = JSON.parse(payloadJson);
  } catch (error) {
    throw new Error(`Failed to decode JWT payload: ${error instanceof Error ? error.message : String(error)}`);
  }
  const payload = await EveSsoJwtPayloadSchema.parseAsync(payloadUnparsed);

  if (payload.azp !== undefined && payload.azp !== clientId) {
    throw new Error("JWT azp claim does not match client ID.");
  }

  if (payload.aud !== undefined) {
    const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    if (!audiences.includes(clientId)) {
      throw new Error("JWT aud claim does not include client ID.");
    }
  }

  if (payload.azp === undefined && payload.aud === undefined) {
    throw new Error("Missing azp or aud claim in JWT payload.");
  }

  const nowSec = Math.floor(Date.now() / MS_PER_SECOND);
  if (payload.exp <= nowSec) {
    throw new Error("JWT token has expired.");
  }

  if (!payload.sub.startsWith(CHARACTER_SUB_PREFIX)) {
    throw new Error("Invalid 'sub' claim in token payload.");
  }

  const characterId = payload.sub.slice(CHARACTER_SUB_PREFIX.length);
  const characterName = payload.name;

  if (!characterId || !/^\d+$/.test(characterId) || !characterName) {
    throw new Error("Missing 'sub' or 'name' claims in token payload.");
  }

  return {
    accessToken: tokenData.access_token,
    refreshToken: tokenData.refresh_token,
    expiresIn: tokenData.expires_in,
    characterId,
    characterName,
  };
}
