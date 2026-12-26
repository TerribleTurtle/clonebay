import { fetchEsi, type EsiResponse } from "../esiClient";
import { evictCachedEsiData } from "../esiCache";
import { z } from "zod";
import { logger } from "../../../utils/logger";

const DEFAULT_MAX_PAGES = 20;

function isNotFoundStatusError(error: unknown): boolean {
  return error instanceof Error && /\bstatus 404\b/.test(error.message);
}

export class EsiFetcher {
  public safeFetch<T>(
    url: string,
    accessToken: string,
    characterId: string,
    schema: z.ZodType<T>,
    name: string,
    method?: string,
    body?: unknown
  ): Promise<EsiResponse<T> | null> {
    const fetchOptions: import('../esiClient').EsiRequestOptions<T> = { url, accessToken, characterId, schema };
    if (method !== undefined) fetchOptions.method = method;
    if (body !== undefined) fetchOptions.body = body;
    return fetchEsi<T>(fetchOptions).catch(error => {
      if (error instanceof z.ZodError) {
        logger.error(`ESI Worker: Contract Validation Error fetching ${name} for ${characterId}`, error);
      } else if (error instanceof TypeError) {
        logger.error(`ESI Worker: Network Error fetching ${name} for ${characterId}`, error.message);
      } else {
        logger.error(`ESI Worker: Error fetching ${name} for ${characterId}`, error);
      }
      throw error;
    });
  }

  public async safeFetchPaginated<T>(
    baseUrl: string,
    accessToken: string,
    characterId: string,
    schema: z.ZodType<T[]>,
    name: string,
    maxPages: number = DEFAULT_MAX_PAGES,
    hasRetriedShrink: boolean = false
  ): Promise<EsiResponse<T[]> | null> {
    const firstPage = await this.safeFetch(baseUrl, accessToken, characterId, schema, name);
    if (!firstPage || !firstPage.data || firstPage.status === 'Offline') {
      return firstPage;
    }

    const totalPages = Math.min(firstPage.totalPages ?? 1, maxPages);
    if (totalPages <= 1) {
      return firstPage;
    }

    const pagePromises: Array<Promise<EsiResponse<T[]> | null>> = [];
    for (let page = 2; page <= totalPages; page++) {
      const separator = baseUrl.includes('?') ? '&' : '?';
      pagePromises.push(
        this.safeFetch(`${baseUrl}${separator}page=${page}`, accessToken, characterId, schema, `${name} (page ${page})`)
      );
    }

    let restPages: Array<EsiResponse<T[]> | null>;
    try {
      restPages = await Promise.all(pagePromises);
    } catch (error) {
      if (isNotFoundStatusError(error)) {
        await evictCachedEsiData(baseUrl);
        if (!hasRetriedShrink && firstPage.cached) {
          return this.safeFetchPaginated(
            baseUrl,
            accessToken,
            characterId,
            schema,
            name,
            maxPages,
            true
          );
        }
      }
      throw error;
    }

    const combined: T[] = [...firstPage.data];
    let allCached = firstPage.cached;

    for (const pageRes of restPages) {
      if (!pageRes || pageRes.status === 'Offline') {
        return { data: null, status: 'Offline', cached: false };
      }
      if (pageRes.data) {
        combined.push(...pageRes.data);
      }
      if (!pageRes.cached) {
        allCached = false;
      }
    }

    return {
      data: combined,
      status: firstPage.status,
      cached: allCached,
      ...(firstPage.totalPages !== undefined ? { totalPages: firstPage.totalPages } : {}),
    };
  }
}
