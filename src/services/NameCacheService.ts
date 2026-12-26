import { del, get, update } from 'idb-keyval';
import type { EsiResolvedName } from '../schemas/esi';
import { NameCacheRecordSchema } from '../schemas/storage';
import { logger } from '../utils/logger';
import { IUniverseEsiService } from './esi/IEsiService';

const CACHE_KEY = 'eve_name_cache';
const MAX_CACHE_SIZE = 10000;
const MAX_BATCH_SIZE = 1000;
const NEGATIVE_CACHE_TTL_MS = 300_000;
const BISECT_DIVISOR = 2;
const CELESTIAL_MIN = 40000000;
const CELESTIAL_MAX = 60000000;
const PLAYER_STRUCTURE_MIN = 1000000000000;
const NUMERIC_ID_REGEX = /^\d+$/;

class NameCacheNoopAbort extends Error {
  constructor() {
    super('Name cache entry does not require update');
    this.name = 'NameCacheNoopAbort';
  }
}

function isNotFoundError(err: unknown): boolean {
  return err instanceof Error && err.message.includes('status 404');
}

export async function removeCharacterFromNameCache(
  characterId: string,
  purgeAll = false
): Promise<void> {
  try {
    if (purgeAll) {
      await del(CACHE_KEY);
      return;
    }
    if (!NUMERIC_ID_REGEX.test(characterId)) {
      return;
    }
    const numericId = Number(characterId);
    await update<unknown>(CACHE_KEY, (existing) => {
      if (existing === undefined) {
        throw new NameCacheNoopAbort();
      }
      const parsedExisting = NameCacheRecordSchema.safeParse(existing);
      if (!parsedExisting.success || !(numericId in parsedExisting.data)) {
        throw new NameCacheNoopAbort();
      }
      const nextCache: Record<number, string> = { ...parsedExisting.data };
      delete nextCache[numericId];
      return nextCache;
    });
  } catch (err) {
    if (err instanceof NameCacheNoopAbort) {
      return;
    }
    logger.error(`Failed to remove character ${characterId} from name cache:`, err);
    throw err;
  }
}

export class NameCacheService {
  private memoryCache = new Map<number, string>();
  private negativeCache = new Map<number, number>();
  private hydratedFromIdb = false;
  private idbLoadPromise: Promise<Map<number, string>> | null = null;

  constructor(
    private esiService: IUniverseEsiService,
    private persistToIdb = true
  ) {}

  private async loadCache(): Promise<Map<number, string>> {
    if (!this.persistToIdb || this.hydratedFromIdb) {
      return this.memoryCache;
    }
    if (!this.idbLoadPromise) {
      this.idbLoadPromise = (async () => {
        try {
          const storedCache = await get<unknown>(CACHE_KEY);
          if (storedCache !== undefined) {
            const parsedCache = NameCacheRecordSchema.safeParse(storedCache);
            if (parsedCache.success) {
              this.memoryCache.clear();
              for (const [idStr, name] of Object.entries(parsedCache.data)) {
                this.memoryCache.set(Number(idStr), name);
              }
            } else {
              logger.error('Corrupted name cache in IndexedDB; evicting cache.', parsedCache.error);
              await del(CACHE_KEY);
              this.memoryCache.clear();
            }
          }
          this.hydratedFromIdb = true;
          return this.memoryCache;
        } catch (err) {
          logger.error('Failed to read name cache from IndexedDB:', err);
          throw err;
        } finally {
          this.idbLoadPromise = null;
        }
      })();
    }
    return this.idbLoadPromise;
  }

  private isNegativelyCached(id: number, nowMs: number): boolean {
    const expiresAt = this.negativeCache.get(id);
    if (expiresAt === undefined) return false;
    if (nowMs >= expiresAt) {
      this.negativeCache.delete(id);
      return false;
    }
    return true;
  }

  private markNegativeCache(id: number, nowMs: number): void {
    this.negativeCache.set(id, nowMs + NEGATIVE_CACHE_TTL_MS);
  }

  private mergeIntoMemoryCache(newlyResolved: ReadonlyMap<number, string>): void {
    for (const [id, name] of newlyResolved.entries()) {
      this.memoryCache.delete(id);
      this.memoryCache.set(id, name);
    }
    while (this.memoryCache.size > MAX_CACHE_SIZE) {
      const oldestKey = this.memoryCache.keys().next().value;
      if (oldestKey === undefined) break;
      this.memoryCache.delete(oldestKey);
    }
  }

  private async resolveBatchWithFallback(ids: number[], nowMs: number): Promise<EsiResolvedName[]> {
    if (ids.length === 0) return [];
    try {
      const response = await this.esiService.resolveNames(ids);
      if (response && response.data) {
        return response.data;
      }
      logger.error('ESI /universe/names/ request failed or returned null.');
      return [];
    } catch (err) {
      if (!isNotFoundError(err)) {
        logger.error('Error resolving names via ESI:', err);
        throw err;
      }
      if (ids.length === 1) {
        const badId = ids[0];
        if (badId !== undefined) {
          this.markNegativeCache(badId, nowMs);
        }
        return [];
      }
      const mid = Math.floor(ids.length / BISECT_DIVISOR);
      const left = await this.resolveBatchWithFallback(ids.slice(0, mid), nowMs);
      const right = await this.resolveBatchWithFallback(ids.slice(mid), nowMs);
      return [...left, ...right];
    }
  }

  async resolveIdsToNames(ids: number[]): Promise<Record<number, string>> {
    if (!ids || ids.length === 0) {
      return {};
    }

    const uniqueIds = Array.from(
      new Set(ids.filter((id) => typeof id === 'number' && Number.isInteger(id) && id > 0 && id <= PLAYER_STRUCTURE_MIN))
    );
    if (uniqueIds.length === 0) {
      return {};
    }

    const cache = await this.loadCache();
    const nowMs = Date.now();

    const missingStandardIds: number[] = [];
    const missingPlanetIds: number[] = [];
    const result: Record<number, string> = {};

    for (const id of uniqueIds) {
      const cachedName = cache.get(id);
      if (cachedName) {
        // Touch LRU entry
        cache.delete(id);
        cache.set(id, cachedName);
        result[id] = cachedName;
      } else if (!this.isNegativelyCached(id, nowMs)) {
        if (id >= CELESTIAL_MIN && id < CELESTIAL_MAX) {
          missingPlanetIds.push(id);
        } else {
          missingStandardIds.push(id);
        }
      }
    }

    const newlyResolved = new Map<number, string>();

    if (missingStandardIds.length > 0) {
      for (let i = 0; i < missingStandardIds.length; i += MAX_BATCH_SIZE) {
        const chunk = missingStandardIds.slice(i, i + MAX_BATCH_SIZE);
        const resolvedChunk = await this.resolveBatchWithFallback(chunk, nowMs);
        for (const resolvedName of resolvedChunk) {
          result[resolvedName.id] = resolvedName.name;
          newlyResolved.set(resolvedName.id, resolvedName.name);
        }
      }
    }

    const getPlanet = this.esiService.getPlanet;
    if (missingPlanetIds.length > 0 && getPlanet) {
      const settledPlanets = await Promise.allSettled(
        missingPlanetIds.map((id) => getPlanet.call(this.esiService, id))
      );
      for (let i = 0; i < missingPlanetIds.length; i++) {
        const planetId = missingPlanetIds[i];
        const settled = settledPlanets[i];
        if (planetId === undefined || !settled) continue;
        if (settled.status === 'fulfilled' && settled.value?.data?.name) {
          result[planetId] = settled.value.data.name;
          newlyResolved.set(planetId, settled.value.data.name);
        } else if (settled.status === 'rejected' && isNotFoundError(settled.reason)) {
          this.markNegativeCache(planetId, nowMs);
        }
      }
    }

    if (newlyResolved.size > 0) {
      this.mergeIntoMemoryCache(newlyResolved);
      if (this.persistToIdb) {
        try {
          await update<unknown>(CACHE_KEY, (existing) => {
            const parsedExisting = NameCacheRecordSchema.safeParse(existing);
            const baseCache: Record<number, string> = parsedExisting.success
              ? parsedExisting.data
              : {};

            const mergedOrder = new Map<number, string>();
            // Oldest first: persisted keys not currently active in memoryCache (e.g. cold or already evicted)
            for (const [idStr, name] of Object.entries(baseCache)) {
              const idNum = Number(idStr);
              if (!newlyResolved.has(idNum) && !this.memoryCache.has(idNum)) {
                mergedOrder.set(idNum, name);
              }
            }
            // Next: active memoryCache keys in LRU order (oldest -> most recently used)
            for (const [memId, memName] of this.memoryCache.entries()) {
              if (!newlyResolved.has(memId) && memId in baseCache) {
                mergedOrder.set(memId, baseCache[memId] ?? memName);
              }
            }
            // Tail (newest): newly resolved entries so low IDs are never evicted before older keys
            for (const [id, name] of newlyResolved.entries()) {
              mergedOrder.delete(id);
              mergedOrder.set(id, name);
            }

            while (mergedOrder.size > MAX_CACHE_SIZE) {
              const oldestKey = mergedOrder.keys().next().value;
              if (oldestKey === undefined) break;
              mergedOrder.delete(oldestKey);
            }

            const persisted: Record<number, string> = {};
            for (const [id, name] of mergedOrder.entries()) {
              persisted[id] = name;
            }
            return persisted;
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
