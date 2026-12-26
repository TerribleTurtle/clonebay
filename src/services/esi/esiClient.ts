import { HttpClient, HttpInterceptor, HttpNext, HttpRequest, HttpResponse } from '../../utils/http/httpClient';
import { evictCachedEsiData, getCachedEsiData, setCachedEsiData } from './esiCache';
import { logger } from '../../utils/logger';
import { z } from 'zod';
import { globalEsiQueue } from '../../utils/esiQueue';
import {
  checkDailyDowntime,
  getAdjustedNow,
  isPaused,
  updateClockDrift,
  checkAndApplyRateLimitError,
  sleep,
  HTTP_STATUS_ERROR_LIMITED,
} from './esiRateLimit';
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
const HTTP_STATUS_SERVICE_UNAVAILABLE = 503;
const BACKOFF_BASE = 2;
const MS_PER_SECOND = 1000;
const TRUSTED_ESI_ORIGIN = 'https://esi.evetech.net';
const TRUSTED_ESI_URL_PREFIX = 'https://esi.evetech.net/';

function parseTotalPages(rawHeader: string | null): number | undefined {
  if (!rawHeader) return undefined;
  const parsed = parseInt(rawHeader, 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}

function makeOfflineResponse(headers: Headers = new Headers()): HttpResponse {
  return {
    status: HTTP_STATUS_SERVICE_UNAVAILABLE,
    headers,
    data: null,
    cached: false,
    esiStatus: 'Offline',
  };
}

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
  totalPages?: number;
}

export { getAdjustedNow, checkDailyDowntime, resetGlobalPauseForTests } from './esiRateLimit';
export { resetQueueForTests } from '../../utils/esiQueue';

export const esiDowntimeInterceptor: HttpInterceptor = async (req, next) => {
  if (checkDailyDowntime()) {
    logger.warn("ESI is offline for daily downtime (11:00-11:15 UTC).");
    return makeOfflineResponse();
  }
  return next(req);
};

export const esiCacheInterceptor: HttpInterceptor = async (req, next) => {
  if ((req.method ?? 'GET').toUpperCase() !== 'GET') {
    return next(req);
  }

  let cachedEntry = await getCachedEsiData(req.url, getAdjustedNow());

  if (cachedEntry !== null) {
    if (getAdjustedNow() < cachedEntry.expires) {
      let cachedData = cachedEntry.data;
      let validated = false;
      if (req.context.schema) {
        try {
          cachedData = await req.context.schema.parseAsync(cachedEntry.data);
          validated = true;
        } catch (err) {
          logger.error(`Cached ESI entry failed schema validation for ${req.url}; evicting cache key.`, err);
          await evictCachedEsiData(req.url);
          cachedEntry = null;
        }
      }
      if (cachedEntry !== null) {
        const hitHeaders = new Headers();
        if (cachedEntry.totalPages !== undefined) {
          hitHeaders.set('X-Pages', String(cachedEntry.totalPages));
        }
        return {
          status: HTTP_STATUS_OK,
          headers: hitHeaders,
          data: cachedData,
          cached: true,
          esiStatus: 'Green',
          schemaValidated: validated,
        };
      }
    } else if (cachedEntry.eTag !== null) {
      req.headers = { ...req.headers, 'If-None-Match': cachedEntry.eTag };
    }
  }

  const response = await next(req);

  if (response.status === HTTP_STATUS_NOT_MODIFIED && cachedEntry !== null) {
    let validatedCachedData = cachedEntry.data;
    let validated = false;
    if (req.context.schema) {
      try {
        validatedCachedData = await req.context.schema.parseAsync(cachedEntry.data);
        validated = true;
      } catch (err) {
        logger.error(`304 cached ESI entry failed schema validation for ${req.url}; evicting cache key.`, err);
        await evictCachedEsiData(req.url);
        throw err;
      }
    }
    const expiresHeader = response.headers.get('Expires');
    const refreshedETag = response.headers.get('ETag') ?? cachedEntry.eTag;
    const totalPages = parseTotalPages(response.headers.get('X-Pages')) ?? cachedEntry.totalPages;
    await setCachedEsiData(
      req.url,
      validatedCachedData,
      refreshedETag,
      expiresHeader,
      getAdjustedNow(),
      totalPages
    );
    const mergedHeaders = new Headers(response.headers);
    if (totalPages !== undefined && !mergedHeaders.has('X-Pages')) {
      mergedHeaders.set('X-Pages', String(totalPages));
    }
    return {
      ...response,
      headers: mergedHeaders,
      status: HTTP_STATUS_OK,
      data: validatedCachedData,
      cached: true,
      esiStatus: 'Green',
      schemaValidated: validated,
    };
  }

  if (response.status >= HTTP_STATUS_OK && response.status < HTTP_STATUS_MULTIPLE_CHOICES) {
    let dataToCache = response.data;
    let validated = false;
    if (req.context.schema) {
      try {
        dataToCache = await req.context.schema.parseAsync(response.data);
        validated = true;
      } catch (err) {
        logger.error(`Failed to parse ESI response before caching for ${req.url}:`, err);
        throw err;
      }
    }
    const eTag = response.headers.get('ETag');
    const expiresHeader = response.headers.get('Expires');
    const totalPages = parseTotalPages(response.headers.get('X-Pages'));
    await setCachedEsiData(req.url, dataToCache, eTag, expiresHeader, getAdjustedNow(), totalPages);
    return {
      ...response,
      data: dataToCache,
      schemaValidated: validated,
    };
  }

  return response;
};

export const esiPauseInterceptor: HttpInterceptor = async (req, next) => {
  if (isPaused()) {
    logger.warn("Global pause is active due to rate limits.");
    return makeOfflineResponse();
  }
  return next(req);
};

export const esiRateLimitInterceptor: HttpInterceptor = async (req, next) => {
  const response = await next(req);
  updateClockDrift(response.headers.get('Date'));
  checkAndApplyRateLimitError(
    response.headers.get('X-Esi-Error-Limit-Remain'),
    response.headers.get('X-Esi-Error-Limit-Reset'),
    response.status
  );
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
    refreshed = await refreshAccessTokenWithMetadata(
      req.context.characterId,
      req.context.accessToken,
      getAdjustedNow()
    );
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

    if (response.esiStatus !== 'Offline' && response.status >= HTTP_STATUS_BAD_REQUEST) {
      throw new Error(`ESI request failed with status ${response.status}`);
    }
  }

  return response;
};

export const esiRetryInterceptor: HttpInterceptor = async (req, next) => {
  const maxRetries = req.context.retries ?? DEFAULT_RETRIES;

  const attempt = async (retriesLeft: number): Promise<HttpResponse> => {
    if (isPaused()) {
      logger.warn("Global pause is active before retry attempt.");
      return makeOfflineResponse();
    }

    const response = await next(req);

    if (response.esiStatus === 'Offline') {
      return response;
    }

    if (response.status === HTTP_STATUS_ERROR_LIMITED) {
      return makeOfflineResponse(response.headers);
    }

    if (response.status === HTTP_STATUS_TOO_MANY_REQUESTS || response.status >= HTTP_STATUS_INTERNAL_SERVER_ERROR) {
      if (isPaused()) {
        return makeOfflineResponse(response.headers);
      }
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

const esiPauseAwareQueueInterceptor = globalEsiQueue.createInterceptor(isPaused);

export const esiClient = new HttpClient()
  .use(esiDowntimeInterceptor)
  .use(esiCacheInterceptor)
  .use(esiPauseInterceptor)
  .use(esiAuthInterceptor)
  .use(esiRetryInterceptor)
  .use(esiPauseAwareQueueInterceptor)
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
        retries,
        schema: options.schema,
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
    if (res.esiStatus !== 'Offline' && res.status >= HTTP_STATUS_OK && res.status < HTTP_STATUS_MULTIPLE_CHOICES) {
      try {
        parsedData = await options.schema.parseAsync(res.data);
      } catch (e) {
        logger.error(`Failed to parse ESI response for ${options.url}:`, e);
        throw e;
      }
    }

    const totalPages = parseTotalPages(res.headers.get('X-Pages'));

    return {
      data: parsedData,
      status: res.esiStatus,
      cached: res.cached,
      ...(totalPages !== undefined ? { totalPages } : {}),
    };
  } catch (error) {
    logger.error(`Error fetching ESI data for ${options.url}:`, error);
    throw error;
  }
}
