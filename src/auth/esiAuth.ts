import { logger } from '../utils/logger';
import { ENV } from '../config/env';
import { OAuthExpiredError } from '../errors/AuthErrors';
import {
  EsiOAuthErrorResponseSchema,
  EsiTokenRefreshResponseSchema,
  type EsiOAuthErrorResponse,
  type EsiTokenRefreshResponse,
} from '../schemas/auth';

const HTTP_STATUS_BAD_REQUEST = 400;
const HTTP_STATUS_UNAUTHORIZED = 401;
const OAUTH_CANDIDATE_EXPIRED_STATUSES = new Set([
  HTTP_STATUS_BAD_REQUEST,
  HTTP_STATUS_UNAUTHORIZED,
]);
const CONFIRMED_OAUTH_EXPIRED_ERRORS = new Set([
  'invalid_grant',
  'invalid_token',
]);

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
  } catch (parseError) {
    logger.warn('Failed to parse OAuth error response as JSON', parseError);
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
    const rawData: unknown = await refreshResponse.json();
    const refreshData: EsiTokenRefreshResponse = await EsiTokenRefreshResponseSchema.parseAsync(rawData);
    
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
