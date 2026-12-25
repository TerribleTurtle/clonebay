import { HttpClient, HttpInterceptor, HttpNext, HttpRequest, HttpResponse } from '../../utils/http/httpClient';
import { getCachedEsiData, setCachedEsiData } from './esiCache';
import { logger } from '../../utils/logger';
import { z } from 'zod';
import { esiQueueInterceptor } from '../../utils/esiQueue';
import { checkDailyDowntime, getAdjustedNow, isPaused, updateClockDrift, checkAndApplyRateLimitError, sleep } from './esiRateLimit';
import { getAuthDictionary } from '../../auth/AuthRepository';
import { refreshAccessTokenWithMetadata, type RefreshAccessTokenResult } from '../../auth/tokenRefresh';

const DEFAULT_RETRIES = 3;
const HTTP_STATUS_OK = 200;
const HTTP_STATUS_MULTIPLE_CHOICES = 300;
const HTTP_STATUS_NOT_MODIFIED = 304;
const HTTP_STATUS_BAD_REQUEST = 400;
const HTTP_STATUS_UNAUTHORIZED = 401;
const HTTP_STATUS_TOO_MANY_REQUESTS = 429;
const HTTP_STATUS_INTERNAL_SERVER_ERROR = 500;
const BACKOFF_BASE = 2;
const MS_PER_SECOND = 1000;
const TRUSTED_ESI_ORIGIN = 'https://esi.evetech.net';
const TRUSTED_ESI_URL_PREFIX = 'https://esi.evetech.net/';

function assertTrustedEsiOrigin(rawUrl: string): void {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error(`Invalid ESI request URL: ${rawUrl}`);
  }
  if (
    parsed.origin !== TRUSTED_ESI_ORIGIN ||
    !parsed.href.startsWith(TRUSTED_ESI_URL_PREFIX) ||
    parsed.username !== '' ||
    parsed.password !== ''
  ) {
    throw new Error(`Refusing ESI request to untrusted origin: ${parsed.origin}`);
  }
}

export interface EsiRequestOptions<T> {
  url: string;
  accessToken: string;
  characterId: string;
  schema: z.ZodSchema<T>;
  method?: string;
  body?: unknown;
}

export interface EsiResponse<T> {
  data: T | null;
  status: 'Green' | 'Yellow' | 'Red' | 'Offline';
  cached: boolean;
}

export { getAdjustedNow, checkDailyDowntime, resetGlobalPauseForTests } from './esiRateLimit';
export { resetQueueForTests } from '../../utils/esiQueue';

export const esiDowntimeInterceptor: HttpInterceptor = async (req, next) => {
  if (checkDailyDowntime()) {
    logger.warn("ESI is offline for daily downtime (11:00-11:15 UTC).");
    return { status: 503, headers: new Headers(), data: null, cached: false, esiStatus: 'Offline' };
  }
  return next(req);
};

export const esiCacheInterceptor: HttpInterceptor = async (req, next) => {
  if ((req.method ?? 'GET').toUpperCase() !== 'GET') {
    return next(req);
  }

  const cachedEntry = await getCachedEsiData(req.url, getAdjustedNow());
  
  if (cachedEntry !== null) {
    if (getAdjustedNow() < cachedEntry.expires) {
      return { status: HTTP_STATUS_OK, headers: new Headers(), data: cachedEntry.data, cached: true, esiStatus: 'Green' };
    }
    if (cachedEntry.eTag !== null) {
      req.headers = { ...req.headers, 'If-None-Match': cachedEntry.eTag };
    }
  }

  const response = await next(req);

  if (response.status === HTTP_STATUS_NOT_MODIFIED && cachedEntry !== null) {
    const expiresHeader = response.headers.get('Expires');
    await setCachedEsiData(req.url, cachedEntry.data, cachedEntry.eTag, expiresHeader, getAdjustedNow());
    return { ...response, status: HTTP_STATUS_OK, data: cachedEntry.data, cached: true, esiStatus: 'Green' };
  }

  if (response.status >= HTTP_STATUS_OK && response.status < HTTP_STATUS_MULTIPLE_CHOICES) {
    const eTag = response.headers.get('ETag');
    const expiresHeader = response.headers.get('Expires');
    await setCachedEsiData(req.url, response.data, eTag, expiresHeader, getAdjustedNow());
  }

  return response;
};

export const esiPauseInterceptor: HttpInterceptor = async (req, next) => {
  if (isPaused()) {
    logger.warn("Global pause is active due to rate limits.");
    return { status: 503, headers: new Headers(), data: null, cached: false, esiStatus: 'Offline' };
  }
  return next(req);
};


export const esiRateLimitInterceptor: HttpInterceptor = async (req, next) => {
  const response = await next(req);
  updateClockDrift(response.headers.get('Date'));
  checkAndApplyRateLimitError(response.headers.get('X-Esi-Error-Limit-Remain'));
  return response;
};

async function refreshAndRetry(
  req: HttpRequest,
  next: HttpNext
): Promise<{ response: HttpResponse; fromNetwork: boolean }> {
  let refreshed: RefreshAccessTokenResult;
  try {
    if (!req.context.characterId) {
      throw new Error("Missing characterId for token refresh");
    }
    refreshed = await refreshAccessTokenWithMetadata(req.context.characterId, req.context.accessToken);
  } catch (refreshError) {
    logger.error('Failed to refresh token:', refreshError);
    throw refreshError;
  }
  req.context.accessToken = refreshed.accessToken;
  req.headers = { ...req.headers, 'Authorization': `Bearer ${refreshed.accessToken}` };
  return { response: await next(req), fromNetwork: refreshed.fromNetwork };
}

export const esiAuthInterceptor: HttpInterceptor = async (req, next) => {
  assertTrustedEsiOrigin(req.url);
  req.headers = { ...req.headers, 'Accept': 'application/json' };

  if (req.context.accessToken && req.context.characterId) {
    const authDict = await getAuthDictionary();
    const storedToken = authDict[req.context.characterId]?.accessToken;
    if (storedToken && storedToken !== req.context.accessToken) {
      req.context.accessToken = storedToken;
    }
  }

  if (req.context.accessToken) {
    req.headers['Authorization'] = `Bearer ${req.context.accessToken}`;
  } else {
    delete req.headers['Authorization'];
    delete req.headers['authorization'];
  }

  if (req.body !== undefined) {
    req.headers['Content-Type'] = 'application/json';
  }

  let response = await next(req);

  if (response.status === HTTP_STATUS_UNAUTHORIZED && Boolean(req.context.accessToken)) {
    const firstAttempt = await refreshAndRetry(req, next);
    response = firstAttempt.response;

    if (response.status === HTTP_STATUS_UNAUTHORIZED && !firstAttempt.fromNetwork) {
      response = (await refreshAndRetry(req, next)).response;
    }

    if (response.status >= HTTP_STATUS_BAD_REQUEST) {
      throw new Error(`ESI request failed with status ${response.status}`);
    }
  }

  return response;
};

export const esiRetryInterceptor: HttpInterceptor = async (req, next) => {
  const maxRetries = req.context.retries ?? DEFAULT_RETRIES;
  
  const attempt = async (retriesLeft: number): Promise<HttpResponse> => {
    const response = await next(req);
    
    if (response.status === HTTP_STATUS_TOO_MANY_REQUESTS || response.status >= HTTP_STATUS_INTERNAL_SERVER_ERROR) {
      if (retriesLeft > 0) {
        const attemptNum = maxRetries - retriesLeft + 1;
        const backoff = Math.pow(BACKOFF_BASE, attemptNum - 1) * MS_PER_SECOND;
        logger.warn(`ESI returned ${response.status}. Retrying in ${backoff}ms...`);
        await sleep(backoff);
        return attempt(retriesLeft - 1);
      }
      throw new Error(`ESI request failed with status ${response.status} after retries.`);
    }

    if (response.status >= HTTP_STATUS_BAD_REQUEST && response.status !== HTTP_STATUS_UNAUTHORIZED) {
      throw new Error(`ESI request failed with status ${response.status}`);
    }

    return response;
  };

  return attempt(maxRetries);
};



export const esiClient = new HttpClient()
  .use(esiDowntimeInterceptor)
  .use(esiCacheInterceptor)
  .use(esiPauseInterceptor)
  .use(esiQueueInterceptor)
  .use(esiAuthInterceptor)
  .use(esiRetryInterceptor)
  .use(esiRateLimitInterceptor);

export async function fetchEsi<T>(options: EsiRequestOptions<T>, retries: number = DEFAULT_RETRIES): Promise<EsiResponse<T>> {
  try {
    assertTrustedEsiOrigin(options.url);
    const req: HttpRequest = {
      url: options.url,
      ...(options.method !== undefined && { method: options.method }),
      ...(options.body !== undefined && { body: options.body }),
      context: {
        characterId: options.characterId,
        accessToken: options.accessToken,
        retries
      }
    };
    const res = await esiClient.request(req);
    if (res.status === HTTP_STATUS_NOT_MODIFIED) {
      throw new Error('ESI request failed with status 304: Not Modified');
    }
    if (res.status === HTTP_STATUS_UNAUTHORIZED) {
      throw new Error(`ESI request failed with status ${res.status}`);
    }
    
    let parsedData: T | null = null;
    if (res.status === HTTP_STATUS_OK && res.data !== null) {
      try {
        parsedData = await options.schema.parseAsync(res.data);
      } catch (e) {
        logger.error(`Failed to parse ESI response for ${options.url}:`, e);
        throw e;
      }
    }

    return {
      data: parsedData,
      status: res.esiStatus,
      cached: res.cached
    };
  } catch (error) {
    logger.error(`Error fetching ESI data for ${options.url}:`, error);
    throw error;
  }
}
