import { logger } from '../utils/logger';
import { ENV } from '../config/env';
import { ALL_ESI_SCOPES, DEFAULT_ESI_SCOPES, mergeScopes } from '../config/scopePacks';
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
  'invalid_client',
  'unauthorized_client',
]);

class JwtClientIdMismatchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'JwtClientIdMismatchError';
  }
}

export class JwtExpiredError extends Error {
  constructor(message: string = 'JWT token has expired.') {
    super(message);
    this.name = 'JwtExpiredError';
  }
}

export class ExpiredAccessTokenWithRotatedRefreshError extends Error {
  constructor(
    message: string,
    public readonly rotatedRefreshToken: string
  ) {
    super(message);
    this.name = 'ExpiredAccessTokenWithRotatedRefreshError';
  }
}

export interface ValidatedEveSsoJwt {
  characterId: string;
  characterName: string;
  scopes: string[];
  exp: number;
  derivedServerNowMs?: number;
}

export interface ValidateEveSsoJwtOptions {
  expectedCharacterId?: string;
  referenceNowMs?: number;
  tokenResponseExpiresInSec?: number;
  trustFreshTokenClock?: boolean;
}

export function parseServerDateMs(dateHeader: string | null): number | undefined {
  if (!dateHeader) {
    return undefined;
  }
  const parsedMs = new Date(dateHeader).getTime();
  return Number.isFinite(parsedMs) ? parsedMs : undefined;
}

export function normalizeJwtScopes(scp: string | readonly string[] | undefined): string[] {
  if (typeof scp === 'string') {
    return mergeScopes(scp.trim().split(/\s+/).filter(Boolean));
  }
  if (Array.isArray(scp)) {
    return mergeScopes(scp);
  }
  return [];
}

function decodeJwtPayloadObject(accessToken: string): unknown {
  const tokenParts = accessToken.split('.');
  if (tokenParts.length !== EXPECTED_JWT_PARTS) {
    throw new Error('Invalid JWT format received from EVE SSO.');
  }

  let payloadBase64 = tokenParts[1]!.replace(/-/g, '+').replace(/_/g, '/');
  while (payloadBase64.length % BASE64_BLOCK_SIZE !== 0) {
    payloadBase64 += '=';
  }

  try {
    const payloadJson = decodeURIComponent(
      atob(payloadBase64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(HEX_RADIX)).slice(SLICE_LAST_TWO))
        .join('')
    );
    // eslint-disable-next-line no-restricted-syntax
    return JSON.parse(payloadJson);
  } catch {
    throw new Error('Failed to decode JWT payload.');
  }
}

/**
 * Non-expiring JWT `scp` extractor for v1 tokens whose 20-minute `exp` may already have elapsed.
 * Returns `null` when the token is not a decodable JWT payload object.
 */
export function extractJwtScopes(accessToken: string): string[] | null {
  const tokenParts = accessToken.split('.');
  if (tokenParts.length !== EXPECTED_JWT_PARTS) {
    return null;
  }
  try {
    const payload = decodeJwtPayloadObject(accessToken);
    if (typeof payload !== 'object' || payload === null || Array.isArray(payload)) {
      return null;
    }
    const rawScp: unknown = 'scp' in payload ? payload.scp : undefined;
    if (rawScp === undefined) {
      return [];
    }
    if (typeof rawScp === 'string') {
      return normalizeJwtScopes(rawScp);
    }
    if (Array.isArray(rawScp) && rawScp.every((entry): entry is string => typeof entry === 'string')) {
      return normalizeJwtScopes(rawScp);
    }
    return null;
  } catch (err) {
    logger.devWarn('Unable to extract JWT scopes from access token', err);
    return null;
  }
}

export async function decodeAndValidateEveSsoJwt(
  accessToken: string,
  clientId: string,
  options: ValidateEveSsoJwtOptions = {}
): Promise<ValidatedEveSsoJwt> {
  const payloadUnparsed = decodeJwtPayloadObject(accessToken);
  const payload = await EveSsoJwtPayloadSchema.parseAsync(payloadUnparsed);

  if (payload.azp !== undefined && payload.azp !== clientId) {
    throw new JwtClientIdMismatchError('JWT azp claim does not match client ID.');
  }

  if (payload.aud !== undefined) {
    const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    if (!audiences.includes(clientId)) {
      throw new JwtClientIdMismatchError('JWT aud claim does not include client ID.');
    }
  }

  if (payload.azp === undefined && payload.aud === undefined) {
    throw new Error('Missing azp or aud claim in JWT payload.');
  }

  if (!payload.sub.startsWith(CHARACTER_SUB_PREFIX)) {
    throw new Error("Invalid 'sub' claim in token payload.");
  }

  const characterId = payload.sub.slice(CHARACTER_SUB_PREFIX.length);
  const characterName = payload.name;

  if (options.expectedCharacterId !== undefined) {
    if (!options.expectedCharacterId || characterId !== options.expectedCharacterId || !characterName) {
      throw new Error('JWT sub claim does not match expected character ID.');
    }
  } else if (!characterId || !/^\d+$/.test(characterId) || !characterName) {
    throw new Error("Missing 'sub' or 'name' claims in token payload.");
  }

  if (payload.iat !== undefined && (payload.iat <= 0 || payload.exp <= payload.iat)) {
    throw new JwtExpiredError('JWT token has expired.');
  }

  let derivedServerNowMs: number | undefined;
  if (options.referenceNowMs !== undefined && Number.isFinite(options.referenceNowMs)) {
    const referenceNowSec = Math.floor(options.referenceNowMs / MS_PER_SECOND);
    if (payload.exp <= referenceNowSec) {
      throw new JwtExpiredError('JWT token has expired.');
    }
    derivedServerNowMs = options.referenceNowMs;
  } else if (
    options.tokenResponseExpiresInSec !== undefined &&
    Number.isFinite(options.tokenResponseExpiresInSec) &&
    options.tokenResponseExpiresInSec > 0
  ) {
    const serverNowSec = payload.exp - options.tokenResponseExpiresInSec;
    if (serverNowSec <= 0) {
      throw new JwtExpiredError('JWT token has expired.');
    }
    derivedServerNowMs = (payload.iat !== undefined ? payload.iat : serverNowSec) * MS_PER_SECOND;
  } else if (options.trustFreshTokenClock) {
    if (payload.iat !== undefined) {
      derivedServerNowMs = payload.iat * MS_PER_SECOND;
    }
  } else {
    const localNowSec = Math.floor(Date.now() / MS_PER_SECOND);
    if (payload.exp <= localNowSec) {
      throw new JwtExpiredError('JWT token has expired.');
    }
  }

  return {
    characterId,
    characterName,
    scopes: normalizeJwtScopes(payload.scp),
    exp: payload.exp,
    ...(derivedServerNowMs !== undefined ? { derivedServerNowMs } : {}),
  };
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
): Promise<{ accessToken: string; refreshToken?: string; scopes: string[] }> {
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
    const serverDateMs = parseServerDateMs(refreshResponse.headers.get('date'));
    const jwtOptions: ValidateEveSsoJwtOptions = {
      expectedCharacterId: characterId,
      ...(serverDateMs !== undefined
        ? { referenceNowMs: serverDateMs }
        : refreshData.expires_in !== undefined
          ? { tokenResponseExpiresInSec: refreshData.expires_in }
          : { trustFreshTokenClock: true }),
    };
    let scopes: string[];
    try {
      ({ scopes } = await decodeAndValidateEveSsoJwt(
        refreshData.access_token,
        clientId,
        jwtOptions
      ));
    } catch (jwtErr) {
      if (jwtErr instanceof JwtClientIdMismatchError) {
        throw new OAuthExpiredError(characterId, jwtErr.message);
      }
      if (
        jwtErr instanceof JwtExpiredError &&
        refreshData.refresh_token !== undefined &&
        refreshData.refresh_token !== currentRefreshToken
      ) {
        throw new ExpiredAccessTokenWithRotatedRefreshError(
          jwtErr.message,
          refreshData.refresh_token
        );
      }
      throw jwtErr;
    }
    
    return {
      accessToken: refreshData.access_token,
      ...(refreshData.refresh_token !== undefined ? { refreshToken: refreshData.refresh_token } : {}),
      scopes,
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


export const ESI_SCOPES: readonly string[] = [...DEFAULT_ESI_SCOPES];
export { ALL_ESI_SCOPES };

export function buildEsiAuthUrl(
  redirectUri: string,
  clientId: string,
  state: string,
  codeChallenge: string,
  requestedScopes: readonly string[] = ESI_SCOPES
): string {
  const scopes = mergeScopes(requestedScopes).join(" ");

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
