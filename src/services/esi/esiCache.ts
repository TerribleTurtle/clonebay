import { get, set, keys, del } from 'idb-keyval';
import { CacheEntrySchema, type CacheEntry } from '../../schemas/storage';
import { logger } from '../../utils/logger';

export type { CacheEntry };

const DEFAULT_CACHE_MINUTES = 5;
const SECONDS_PER_MINUTE = 60;
const MS_PER_SECOND = 1000;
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

// eslint-disable-next-line @typescript-eslint/no-unused-vars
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
    const updatedEntry: CacheEntry = {
      ...parsed.data,
      lastAccessed: Date.now(),
    };
    await set(url, updatedEntry);
    return updatedEntry;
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
  nowMs: number
): Promise<void> {
  try {
    let expires = nowMs + DEFAULT_CACHE_MINUTES * SECONDS_PER_MINUTE * MS_PER_SECOND;
    if (expiresHeader !== null) {
      // eslint-disable-next-line no-restricted-syntax
      const parsed = Date.parse(expiresHeader);
      if (!Number.isNaN(parsed)) {
        expires = parsed;
      }
    }
    
    const entry: CacheEntry = {
      data,
      eTag,
      expires,
      lastAccessed: Date.now()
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

export async function deleteCachedCharacterEsiData(characterId: string): Promise<void> {
  if (!characterId) return;
  try {
    const characterSegment = `/characters/${characterId}/`;
    const allKeys = await keys();
    const keysToDelete = allKeys.filter(
      (key): key is string =>
        typeof key === 'string' &&
        key.startsWith(ESI_ORIGIN_PREFIX) &&
        key.includes(characterSegment)
    );
    await Promise.all(keysToDelete.map((key) => del(key)));
  } catch (error) {
    logger.error(`Failed to delete cached ESI data for character ${characterId}`, error);
    throw error;
  }
}
