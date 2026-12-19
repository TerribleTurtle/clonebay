import { del, get, update } from 'idb-keyval';
import { NameCacheRecordSchema } from '../schemas/storage';
import { logger } from '../utils/logger';
import { IUniverseEsiService } from './esi/IEsiService';

const CACHE_KEY = 'eve_name_cache';
const MAX_CACHE_SIZE = 10000; // Limit unbounded growth

export class NameCacheService {
  constructor(private esiService: IUniverseEsiService) {}

  async resolveIdsToNames(ids: number[]): Promise<Record<number, string>> {
    if (!ids || ids.length === 0) {
      return {};
    }

    const isResolvableId = (id: number) => {
      const CELESTIAL_MIN = 40000000;
      const CELESTIAL_MAX = 60000000;
      const PLAYER_STRUCTURE_MIN = 1000000000000;

      if (typeof id !== 'number' || id <= 0) return false;
      if (id >= CELESTIAL_MIN && id < CELESTIAL_MAX) return false;
      if (id > PLAYER_STRUCTURE_MIN) return false;
      return true;
    };

    const validIds = ids.filter(isResolvableId);
    if (validIds.length === 0) {
      return {};
    }

    const uniqueIds = Array.from(new Set(validIds));

    let cache: Record<number, string> = {};
    try {
      const storedCache = await get<unknown>(CACHE_KEY);
      if (storedCache !== undefined) {
        const parsedCache = NameCacheRecordSchema.safeParse(storedCache);
        if (parsedCache.success) {
          cache = parsedCache.data;
        } else {
          logger.error('Corrupted name cache in IndexedDB; evicting cache.', parsedCache.error);
          await del(CACHE_KEY);
        }
      }
    } catch (err) {
      logger.error('Failed to read name cache from IndexedDB:', err);
      throw err;
    }

    const missingIds: number[] = [];
    const result: Record<number, string> = {};

    for (const id of uniqueIds) {
      const cachedName = cache[id];
      if (cachedName) {
        result[id] = cachedName;
      } else {
        missingIds.push(id);
      }
    }

    if (missingIds.length > 0) {
      const newlyResolved: Record<number, string> = {};

      try {
        const response = await this.esiService.resolveNames(missingIds);

        if (response && response.data) {
          for (const resolvedName of response.data) {
            result[resolvedName.id] = resolvedName.name;
            newlyResolved[resolvedName.id] = resolvedName.name;
          }
        } else {
          logger.error('ESI /universe/names/ request failed or returned null.');
        }
      } catch (err) {
        logger.error('Error resolving names via ESI:', err);
        throw err;
      }

      if (Object.keys(newlyResolved).length > 0) {
        try {
          await update<unknown>(CACHE_KEY, (existing) => {
            const parsedExisting = NameCacheRecordSchema.safeParse(existing);
            const baseCache: Record<number, string> = parsedExisting.success
              ? parsedExisting.data
              : {};
            const merged: Record<number, string> = {
              ...baseCache,
              ...newlyResolved,
            };
            const cachedKeys = Object.keys(merged);
            if (cachedKeys.length > MAX_CACHE_SIZE) {
              const keysToRemove = cachedKeys.slice(0, cachedKeys.length - MAX_CACHE_SIZE);
              for (const key of keysToRemove) {
                delete merged[Number(key)];
              }
            }
            return merged;
          });
        } catch (err) {
          logger.error('Failed to update name cache in IndexedDB:', err);
          throw err;
        }
      }
    }

    return result;
  }
}
