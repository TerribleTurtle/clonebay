import { get, set, keys, del } from 'idb-keyval';
import { CacheEntrySchema, type CacheEntry } from '../../schemas/storage';
import { logger } from '../../utils/logger';

export type { CacheEntry };

const DEFAULT_CACHE_MINUTES = 5;
const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;
const MS_PER_SECOND = 1000;
const MAX_CACHE_TTL_MS = HOURS_PER_DAY * MINUTES_PER_HOUR * SECONDS_PER_MINUTE * MS_PER_SECOND;
const MAX_CACHE_ENTRIES = 500; // Limit to prevent unbounded growth
const GC_PROBABILITY = 0.1;
const ESI_ORIGIN_PREFIX = 'https://esi.evetech.net/';

// Background GC
async function enforceCacheLimits(nowMs: number) {
  try {
    const allKeys = await keys();
    const esiKeys = allKeys.filter((k): k is string => typeof k === 'string' && k.startsWith('https://'));

    if (esiKeys.length <= MAX_CACHE_ENTRIES) return;

    const entries = await Promise.all(
      esiKeys.map(async key => {
        const raw = await get<unknown>(key);
        const parsed = CacheEntrySchema.safeParse(raw);
        return { key, entry: parsed.success ? parsed.data : undefined };
      })
    );

    entries.sort((a, b) => {
      if (!a.entry && !b.entry) return 0;
      if (!a.entry) return -1;
      if (!b.entry) return 1;
      if (a.entry.expires < nowMs && b.entry.expires >= nowMs) return -1;
      if (b.entry.expires < nowMs && a.entry.expires >= nowMs) return 1;
      return (a.entry.lastAccessed || 0) - (b.entry.lastAccessed || 0);
    });

    const toDelete = entries.slice(0, entries.length - MAX_CACHE_ENTRIES);
    await Promise.all(toDelete.map(e => del(e.key)));
  } catch (err) {
    logger.error('Failed to enforce cache limits', err);
  }
}

export async function evictCachedEsiData(url: string): Promise<void> {
  try {
    await del(url);
  } catch (error) {
    logger.error(`Failed to evict cache key for ${url}`, error);
  }
}

export async function getCachedEsiData(url: string, _nowMs: number): Promise<CacheEntry | null> {
  try {
    const raw = await get<unknown>(url);
    if (raw === undefined) {
      return null;
    }
    const parsed = CacheEntrySchema.safeParse(raw);
    if (!parsed.success) {
      logger.error(`Corrupted ESI cache entry for ${url}; evicting cache key`, parsed.error);
      await del(url);
      return null;
    }
    return parsed.data;
  } catch (error) {
    logger.error(`Failed to get cache for ${url}`, error);
    throw error;
  }
}

export async function setCachedEsiData(
  url: string,
  data: unknown,
  eTag: string | null,
  expiresHeader: string | null,
  nowMs: number,
  totalPages?: number
): Promise<void> {
  try {
    let expires = nowMs + DEFAULT_CACHE_MINUTES * SECONDS_PER_MINUTE * MS_PER_SECOND;
    const maxExpires = nowMs + MAX_CACHE_TTL_MS;
    if (expiresHeader !== null) {
      const parsed = new Date(expiresHeader).getTime();
      if (Number.isFinite(parsed)) {
        expires = Math.min(parsed, maxExpires);
      }
    }

    const entry: CacheEntry = {
      data,
      eTag,
      expires,
      lastAccessed: Date.now(),
      ...(totalPages !== undefined && Number.isInteger(totalPages) && totalPages > 0
        ? { totalPages }
        : {}),
    };

    await set(url, entry);

    // Probabilistic background GC to avoid blocking main thread on every request
    if (Math.random() < GC_PROBABILITY) {
      enforceCacheLimits(nowMs).catch((gcErr: unknown) => {
        logger.error('Unexpected background cache GC failure', gcErr);
      });
    }
  } catch (error) {
    logger.error(`Failed to set cache for ${url}`, error);
    throw error;
  }
}

export interface DeleteCharacterCacheOptions {
  remainingCharacterIds: readonly string[];
  removedCorpIds?: readonly number[];
  retainedCorpIds?: readonly number[];
}

function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function extractCachedCorporationId(rawEntry: unknown): number | null {
  const parsed = CacheEntrySchema.safeParse(rawEntry);
  if (!parsed.success || typeof parsed.data.data !== 'object' || parsed.data.data === null) {
    return null;
  }
  if (!('corporation_id' in parsed.data.data)) {
    return null;
  }
  const corpId = parsed.data.data.corporation_id;
  return typeof corpId === 'number' && Number.isInteger(corpId) && corpId > 0 ? corpId : null;
}

async function readCachedCorpIdsForCharacter(
  allEsiKeys: readonly string[],
  characterId: string
): Promise<number[]> {
  const rootPattern = new RegExp(
    `^https://esi\\.evetech\\.net/[^/]+/characters/${escapeRegExp(characterId)}/$`
  );
  const matchingRoots = allEsiKeys.filter((key) => rootPattern.test(key));
  const corpIds: number[] = [];
  for (const key of matchingRoots) {
    const corpId = extractCachedCorporationId(await get<unknown>(key));
    if (corpId !== null) {
      corpIds.push(corpId);
    }
  }
  return corpIds;
}

export async function deleteCachedCharacterEsiData(
  characterId: string,
  options?: DeleteCharacterCacheOptions
): Promise<void> {
  if (!characterId) return;
  try {
    const characterSegment = `/characters/${characterId}/`;
    const allKeys = await keys();
    const allEsiKeys = allKeys.filter(
      (key): key is string => typeof key === 'string' && key.startsWith(ESI_ORIGIN_PREFIX)
    );
    const keysToDelete = new Set<string>(
      allEsiKeys.filter((key) => key.includes(characterSegment))
    );

    if (options !== undefined) {
      if (options.remainingCharacterIds.length === 0) {
        const corpStructuresPattern = /^https:\/\/esi\.evetech\.net\/[^/]+\/corporations\/\d+\/structures\/(?:\?.*)?$/;
        const warsPattern = /^https:\/\/esi\.evetech\.net\/[^/]+\/wars\//;
        const universeSystemsPattern = /^https:\/\/esi\.evetech\.net\/[^/]+\/universe\/systems\//;
        const universePlanetsPattern = /^https:\/\/esi\.evetech\.net\/[^/]+\/universe\/planets\//;
        for (const key of allEsiKeys) {
          if (
            corpStructuresPattern.test(key) ||
            warsPattern.test(key) ||
            universeSystemsPattern.test(key) ||
            universePlanetsPattern.test(key)
          ) {
            keysToDelete.add(key);
          }
        }
        for (const key of allKeys) {
          if (typeof key === 'string' && key.startsWith('sde_system_')) {
            keysToDelete.add(key);
          }
        }
      } else {
        const candidateRemovedCorps = new Set<number>(options.removedCorpIds ?? []);
        for (const corpId of await readCachedCorpIdsForCharacter(allEsiKeys, characterId)) {
          candidateRemovedCorps.add(corpId);
        }

        if (candidateRemovedCorps.size > 0) {
          const retainedCorps = new Set<number>(options.retainedCorpIds ?? []);
          for (const remId of options.remainingCharacterIds) {
            if (remId === characterId) continue;
            for (const corpId of await readCachedCorpIdsForCharacter(allEsiKeys, remId)) {
              retainedCorps.add(corpId);
            }
          }

          for (const corpId of candidateRemovedCorps) {
            if (!retainedCorps.has(corpId)) {
              const corpSegment = `/corporations/${corpId}/structures/`;
              for (const key of allEsiKeys) {
                if (key.includes(corpSegment)) {
                  keysToDelete.add(key);
                }
              }
            }
          }
        }
      }
    }

    await Promise.all(Array.from(keysToDelete).map((key) => del(key)));
  } catch (error) {
    logger.error(`Failed to delete cached ESI data for character ${characterId}`, error);
    throw error;
  }
}
