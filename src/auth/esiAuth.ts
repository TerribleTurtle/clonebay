import { logger } from '../utils/logger';
import { ENV } from '../config/env';
import { OAuthExpiredError } from '../errors/AuthErrors';
import {
  EsiOAuthErrorResponseSchema,
  EsiTokenRefreshResponseSchema,
  EveSsoJwtPayloadSchema,
  type EsiOAuthErrorResponse,
  type EsiTokenRefreshResponse,
} from '../schemas/auth';

const HTTP_STATUS_BAD_REQUEST = 400;
const HTTP_STATUS_UNAUTHORIZED = 401;
const EXPECTED_JWT_PARTS = 3;
const HEX_RADIX = 16;
const SLICE_LAST_TWO = -2;
const BASE64_BLOCK_SIZE = 4;
const MS_PER_SECOND = 1000;
const CHARACTER_SUB_PREFIX = 'CHARACTER:EVE:';
const OAUTH_CANDIDATE_EXPIRED_STATUSES = new Set([
  HTTP_STATUS_BAD_REQUEST,
  HTTP_STATUS_UNAUTHORIZED,
]);
const CONFIRMED_OAUTH_EXPIRED_ERRORS = new Set([
  'invalid_grant',
  'invalid_token',
]);

export interface ValidatedEveSsoJwt {
  characterId: string;
  characterName: string;
}

export async function decodeAndValidateEveSsoJwt(
  accessToken: string,
  clientId: string,
  expectedCharacterId?: string
): Promise<ValidatedEveSsoJwt> {
  const tokenParts = accessToken.split('.');
  if (tokenParts.length !== EXPECTED_JWT_PARTS) {
    throw new Error('Invalid JWT format received from EVE SSO.');
  }

  let payloadBase64 = tokenParts[1]!.replace(/-/g, '+').replace(/_/g, '/');
  while (payloadBase64.length % BASE64_BLOCK_SIZE !== 0) {
    payloadBase64 += '=';
  }

  let payloadUnparsed: unknown;
  try {
    const payloadJson = decodeURIComponent(
      atob(payloadBase64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(HEX_RADIX)).slice(SLICE_LAST_TWO))
        .join('')
    );
    // eslint-disable-next-line no-restricted-syntax
    payloadUnparsed = JSON.parse(payloadJson);
  } catch {
    throw new Error('Failed to decode JWT payload.');
  }

  const payload = await EveSsoJwtPayloadSchema.parseAsync(payloadUnparsed);

  if (payload.azp !== undefined && payload.azp !== clientId) {
    throw new Error('JWT azp claim does not match client ID.');
  }

  if (payload.aud !== undefined) {
    const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    if (!audiences.includes(clientId)) {
      throw new Error('JWT aud claim does not include client ID.');
    }
  }

  if (payload.azp === undefined && payload.aud === undefined) {
    throw new Error('Missing azp or aud claim in JWT payload.');
  }

  const nowSec = Math.floor(Date.now() / MS_PER_SECOND);
  if (payload.exp <= nowSec) {
    throw new Error('JWT token has expired.');
  }

  if (!payload.sub.startsWith(CHARACTER_SUB_PREFIX)) {
    throw new Error("Invalid 'sub' claim in token payload.");
  }

  const characterId = payload.sub.slice(CHARACTER_SUB_PREFIX.length);
  const characterName = payload.name;

  if (expectedCharacterId !== undefined) {
    if (!expectedCharacterId || characterId !== expectedCharacterId || !characterName) {
      throw new Error('JWT sub claim does not match expected character ID.');
    }
  } else if (!characterId || !/^\d+$/.test(characterId) || !characterName) {
    throw new Error("Missing 'sub' or 'name' claims in token payload.");
  }

  return { characterId, characterName };
}

async function parseOAuthErrorBody(response: Response): Promise<EsiOAuthErrorResponse | null> {
  try {
    let raw: unknown = null;
    if (typeof response.text === 'function') {
      const text = await response.text();
      if (!text.trim()) {
        return null;
      }
      // eslint-disable-next-line no-restricted-syntax
      raw = JSON.parse(text);
    } else if (typeof response.json === 'function') {
      raw = await response.json();
    } else {
      return null;
    }
    const parsed = EsiOAuthErrorResponseSchema.safeParse(raw);
    if (!parsed.success) {
      logger.warn(
        `OAuth error response failed schema validation (status ${response.status})`,
        parsed.error
      );
      return null;
    }
    return parsed.data;
  } catch {
    logger.warn('Failed to parse OAuth error response as JSON');
    return null;
  }
}

export async function fetchNewToken(
  characterId: string,
  currentRefreshToken: string,
  signal?: AbortSignal
): Promise<{ accessToken: string; refreshToken?: string }> {
  if (signal?.aborted) {
    throw new Error('Refresh token request timed out');
  }
  const clientId = ENV.NEXT_PUBLIC_EVE_CLIENT_ID;
  let refreshResponse;
  try {
    // eslint-disable-next-line no-restricted-globals
    refreshResponse = await fetch('https://login.eveonline.com/v2/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: currentRefreshToken,
        client_id: clientId,
      }),
      ...(signal !== undefined ? { signal } : {}),
    });
  } catch (error) {
    logger.error(`Network error refreshing access token for character ${characterId}`, error);
    throw new Error(`Network error refreshing access token for character ${characterId}: ${error}`);
  }
  if (refreshResponse.ok) {
    let rawData: unknown;
    try {
      rawData = await refreshResponse.json();
    } catch {
      logger.error('Invalid JSON response refreshing access token');
      throw new Error('Invalid JSON response from EVE SSO token endpoint.');
    }
    const refreshData: EsiTokenRefreshResponse = await EsiTokenRefreshResponseSchema.parseAsync(rawData);
    await decodeAndValidateEveSsoJwt(refreshData.access_token, clientId, characterId);
    
    return {
      accessToken: refreshData.access_token,
      ...(refreshData.refresh_token !== undefined ? { refreshToken: refreshData.refresh_token } : {})
    };
  } else {
    const message = `ESI OAuth Refresh failed with status ${refreshResponse.status}`;
    if (OAUTH_CANDIDATE_EXPIRED_STATUSES.has(refreshResponse.status)) {
      const oauthError = await parseOAuthErrorBody(refreshResponse);
      if (oauthError !== null && CONFIRMED_OAUTH_EXPIRED_ERRORS.has(oauthError.error)) {
        throw new OAuthExpiredError(characterId, message, refreshResponse.status);
      }
    }
    throw new Error(message);
  }
}


export const ESI_SCOPES = [
  "esi-skills.read_skillqueue.v1",
  "esi-skills.read_skills.v1",
  "esi-industry.read_character_jobs.v1",
  "esi-planets.manage_planets.v1",
  "esi-wallet.read_character_wallet.v1",
  "esi-location.read_location.v1",
  "esi-clones.read_clones.v1",
  "esi-characters.read_fatigue.v1",
  "esi-location.read_ship_type.v1",
  "esi-mail.read_mail.v1",
  "esi-contracts.read_character_contracts.v1",
  "esi-markets.read_character_orders.v1",
  "esi-characters.read_notifications.v1",
  "esi-characters.read_corporation_roles.v1",
  "esi-corporations.read_structures.v1"
];

export function buildEsiAuthUrl(redirectUri: string, clientId: string, state: string, codeChallenge: string): string {
  const scopes = ESI_SCOPES.join(" ");

  const params = new URLSearchParams({
    response_type: "code",
    redirect_uri: redirectUri,
    client_id: clientId,
    scope: scopes,
    state: state,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
  });

  return `https://login.eveonline.com/v2/oauth/authorize?${params.toString()}`;
}
