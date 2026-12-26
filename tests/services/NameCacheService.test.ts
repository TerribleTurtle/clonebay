import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NameCacheService } from '../../src/services/NameCacheService';
import * as idbKeyval from 'idb-keyval';
import { logger } from '../../src/utils/logger';
import { IEsiService } from '../../src/services/esi/IEsiService';

vi.mock('idb-keyval', () => ({
  get: vi.fn(),
  set: vi.fn(),
  del: vi.fn(),
  update: vi.fn(),
}));

vi.mock('../../src/utils/logger', () => ({
  logger: {
    error: vi.fn(),
    info: vi.fn(),
    warn: vi.fn()
  }
}));

describe('NameCacheService', () => {
  let service: NameCacheService;
  let mockEsiService: IEsiService;

  beforeEach(() => {
    mockEsiService = {
      universe: { resolveNames: vi.fn() },
    } as unknown as IEsiService;

    service = new NameCacheService(mockEsiService.universe);
    vi.mocked(idbKeyval.get).mockResolvedValue({});
    vi.mocked(idbKeyval.update).mockImplementation(async (key, updater) => {
      const current = await idbKeyval.get(key);
      const next = updater(current);
      await idbKeyval.set(key, next);
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('should test error logging when ESI resolveNames returns null', async () => {
    // Return a null response simulating failure
    vi.mocked(mockEsiService.universe.resolveNames).mockResolvedValue(null);

    const result = await service.resolveIdsToNames([123, 456]);
    
    // It should not throw, but log an error and return empty resolution (or whatever was cached)
    expect(result).toEqual({});
    expect(logger.error).toHaveBeenCalledWith('ESI /universe/names/ request failed or returned null.');
  });

  it('should successfully resolve and cache new ids', async () => {
    vi.mocked(mockEsiService.universe.resolveNames).mockResolvedValue({
      status: 'Green',
      cached: false,
      data: [{ id: 123, name: 'Test Name 123', category: 'character' }]
    });

    const result = await service.resolveIdsToNames([123]);
    expect(result).toEqual({ 123: 'Test Name 123' });
    expect(idbKeyval.set).toHaveBeenCalledWith('eve_name_cache', { 123: 'Test Name 123' });
    expect(idbKeyval.update).toHaveBeenCalledWith('eve_name_cache', expect.any(Function));
  });

  it('re-throws unexpected ESI exceptions after logging loudly', async () => {
    const networkErr = new Error('ESI 502 Bad Gateway');
    vi.mocked(mockEsiService.universe.resolveNames).mockRejectedValueOnce(networkErr);

    await expect(service.resolveIdsToNames([123])).rejects.toThrow('ESI 502 Bad Gateway');
    expect(logger.error).toHaveBeenCalledWith('Error resolving names via ESI:', networkErr);
  });

  it('atomically merges concurrent batches without lost updates and enforces MAX_CACHE_SIZE eviction', async () => {
    const realIdb = await vi.importActual<typeof import('idb-keyval')>('idb-keyval');
    await realIdb.clear();
    vi.mocked(idbKeyval.get).mockImplementation((key) => realIdb.get(key));
    vi.mocked(idbKeyval.set).mockImplementation((key, val) => realIdb.set(key, val));
    vi.mocked(idbKeyval.del).mockImplementation((key) => realIdb.del(key));
    vi.mocked(idbKeyval.update).mockImplementation((key, updater) => realIdb.update(key, updater));

    let releaseFirst!: () => void;
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });

    vi.mocked(mockEsiService.universe.resolveNames).mockImplementation(async (ids) => {
      if (ids[0] === 101) {
        await firstGate;
      }
      return {
        status: 'Green',
        cached: false,
        data: ids.map((id) => ({ id, name: `Pilot-${id}`, category: 'character' })),
      };
    });

    const p1 = service.resolveIdsToNames([101]);
    const p2 = service.resolveIdsToNames([202]);
    // Let p2 finish while p1 is still in flight after both read an empty initial cache
    const res2 = await p2;
    releaseFirst();
    const res1 = await p1;

    expect(res1).toEqual({ 101: 'Pilot-101' });
    expect(res2).toEqual({ 202: 'Pilot-202' });
    expect(await realIdb.get('eve_name_cache')).toEqual({
      101: 'Pilot-101',
      202: 'Pilot-202',
    });

    // Seed 10,000 entries and resolve 2 new IDs to verify MAX_CACHE_SIZE eviction inside update()
    const fullCache: Record<number, string> = {};
    for (let i = 1; i <= 10000; i++) {
      fullCache[i] = `Entry-${i}`;
    }
    await realIdb.set('eve_name_cache', fullCache);

    await service.resolveIdsToNames([10001, 10002]);
    const evictedCache = await realIdb.get<Record<number, string>>('eve_name_cache');
    expect(Object.keys(evictedCache ?? {})).toHaveLength(10000);
    expect(evictedCache?.[1]).toBeUndefined();
    expect(evictedCache?.[2]).toBeUndefined();
    expect(evictedCache?.[10001]).toBe('Pilot-10001');
    expect(evictedCache?.[10002]).toBe('Pilot-10002');
    await realIdb.clear();
  });

  it('evicts corrupted IndexedDB name cache entry, logs logger.error, and treats read as cache miss', async () => {
    vi.mocked(idbKeyval.get).mockResolvedValueOnce({
      notANumericId: 'Corrupted',
    });
    vi.mocked(mockEsiService.universe.resolveNames).mockResolvedValueOnce({
      status: 'Green',
      cached: false,
      data: [{ id: 123, name: 'Fresh Name 123', category: 'character' }],
    });

    const result = await service.resolveIdsToNames([123]);
    expect(result).toEqual({ 123: 'Fresh Name 123' });
    expect(logger.error).toHaveBeenCalledWith(
      'Corrupted name cache in IndexedDB; evicting cache.',
      expect.anything()
    );
    expect(idbKeyval.del).toHaveBeenCalledWith('eve_name_cache');
  });

  it('bypasses IndexedDB completely and caches in memory when persistToIdb is false', async () => {
    const mockModeCache = new NameCacheService(mockEsiService.universe, false);
    vi.mocked(mockEsiService.universe.resolveNames).mockResolvedValueOnce({
      status: 'Green',
      cached: false,
      data: [{ id: 60003760, name: 'Jita IV - Moon 4', category: 'station' }],
    });

    const first = await mockModeCache.resolveIdsToNames([60003760]);
    const second = await mockModeCache.resolveIdsToNames([60003760]);

    expect(first).toEqual({ 60003760: 'Jita IV - Moon 4' });
    expect(second).toEqual({ 60003760: 'Jita IV - Moon 4' });
    expect(mockEsiService.universe.resolveNames).toHaveBeenCalledTimes(1);
    expect(idbKeyval.get).not.toHaveBeenCalled();
    expect(idbKeyval.set).not.toHaveBeenCalled();
    expect(idbKeyval.update).not.toHaveBeenCalled();
    expect(idbKeyval.del).not.toHaveBeenCalled();
  });

  it('hydrates IndexedDB cache once per live NameCacheService instance and reuses memory cache on subsequent lookups', async () => {
    vi.mocked(idbKeyval.get).mockResolvedValueOnce({ 60003760: 'Jita IV - Moon 4' });

    const first = await service.resolveIdsToNames([60003760]);
    const second = await service.resolveIdsToNames([60003760]);

    expect(first).toEqual({ 60003760: 'Jita IV - Moon 4' });
    expect(second).toEqual({ 60003760: 'Jita IV - Moon 4' });
    expect(idbKeyval.get).toHaveBeenCalledTimes(1);
    expect(mockEsiService.universe.resolveNames).not.toHaveBeenCalled();
  });
});

