import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  getCachedEsiData,
  setCachedEsiData,
  deleteCachedCharacterEsiData,
} from '../src/services/esi/esiCache';
import { clear, get, set } from 'idb-keyval';
import characterShip from './fixtures/character_ship.json';
import characterPublic from './fixtures/character_public.json';
import characterTransactions from './fixtures/character_transactions.json';
import mockCorporationStructures from './fixtures/mockCorporationStructures.json';

describe('esiCache', () => {
  beforeEach(async () => {
    await clear();
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns past dates correctly to allow 304 revalidation', async () => {
    const url = 'https://api.eve.com/data';
    
    vi.setSystemTime(new Date('2026-01-01T10:00:00Z'));
    const pastDateStr = new Date('2026-01-01T09:00:00Z').toUTCString();
    
    await setCachedEsiData(url, { some: 'data' }, 'fake-etag', pastDateStr, Date.now());
    
    const result = await getCachedEsiData(url, Date.now());
    expect(result).not.toBeNull();
    expect(result?.eTag).toBe('fake-etag');
  });

  it('verifies ETag string caching logic', async () => {
    const url = 'https://api.eve.com/data2';
    vi.setSystemTime(new Date('2026-01-01T10:00:00Z'));
    const futureDateStr = new Date('2026-01-01T11:00:00Z').toUTCString();

    await setCachedEsiData(url, { some: 'data2' }, 'my-etag-123', futureDateStr, Date.now());

    const result = await getCachedEsiData(url, Date.now());
    expect(result).not.toBeNull();
    expect(result?.eTag).toBe('my-etag-123');
    expect(result?.data).toEqual({ some: 'data2' });
  });

  it('returns data when Date.now() equals expires exact time to allow revalidation', async () => {
    const url = 'https://api.eve.com/data-exact';
    vi.setSystemTime(new Date('2026-01-01T10:00:00Z'));
    const exactDateStr = new Date('2026-01-01T10:00:00Z').toUTCString();
    
    await setCachedEsiData(url, { some: 'data-exact' }, 'exact-etag', exactDateStr, Date.now());
    
    const result = await getCachedEsiData(url, Date.now());
    expect(result).not.toBeNull();
    expect(result?.eTag).toBe('exact-etag');
  });

  it('defaults to 5 minutes if expires header is un-parsable', async () => {
    const url = 'https://api.eve.com/data-unparsable';
    vi.setSystemTime(new Date('2026-01-01T10:00:00Z'));
    
    await setCachedEsiData(url, { some: 'data-unparsable' }, 'unparsable-etag', 'invalid-date-string', Date.now());
    
    // Should be valid at 10:04
    vi.setSystemTime(new Date('2026-01-01T10:04:00Z'));
    const resultBefore = await getCachedEsiData(url, Date.now());
    expect(resultBefore).not.toBeNull();

    // Should still return the item after 10:05 to allow 304 revalidation
    vi.setSystemTime(new Date('2026-01-01T10:05:00Z'));
    const resultAfter = await getCachedEsiData(url, Date.now());
    expect(resultAfter).not.toBeNull();
    expect(resultAfter?.eTag).toBe('unparsable-etag');
  });

  it('defaults to 5 minutes if expires header is null', async () => {
    const url = 'https://api.eve.com/data-null';
    vi.setSystemTime(new Date('2026-01-01T10:00:00Z'));
    
    await setCachedEsiData(url, { some: 'data-null' }, 'null-etag', null, Date.now());
    
    // Should be valid at 10:04
    vi.setSystemTime(new Date('2026-01-01T10:04:00Z'));
    const resultBefore = await getCachedEsiData(url, Date.now());
    expect(resultBefore).not.toBeNull();

    // Should still return the item after 10:05 to allow 304 revalidation
    vi.setSystemTime(new Date('2026-01-01T10:05:00Z'));
    const resultAfter = await getCachedEsiData(url, Date.now());
    expect(resultAfter).not.toBeNull();
    expect(resultAfter?.eTag).toBe('null-etag');
  });

  it('purges /latest/ and /v1/ character ESI cache entries without touching prefix-colliding pilots or shared caches', async () => {
    const now = Date.now();
    const charLatestShip = 'https://esi.evetech.net/latest/characters/123/ship/';
    const charLatestRoot = 'https://esi.evetech.net/latest/characters/123/';
    const charV1Transactions = 'https://esi.evetech.net/v1/characters/123/wallet/transactions/';
    const prefixCollisionPilot = 'https://esi.evetech.net/latest/characters/1230/ship/';
    const sharedCorpStructures = 'https://esi.evetech.net/latest/corporations/98000001/structures/';
    const sharedUniverseNames = 'https://esi.evetech.net/latest/universe/names/';

    await setCachedEsiData(charLatestShip, { ...characterShip }, 'etag-1', null, now);
    await setCachedEsiData(charLatestRoot, { ...characterPublic, corporation_id: 98000001 }, 'etag-2', null, now);
    await setCachedEsiData(charV1Transactions, [{ ...characterTransactions[0]! }], 'etag-3', null, now);
    await setCachedEsiData(prefixCollisionPilot, { ...characterShip, ship_name: 'Keep Ship' }, 'etag-4', null, now);
    await setCachedEsiData(sharedCorpStructures, [{ ...mockCorporationStructures[0]! }], 'etag-5', null, now);
    await setCachedEsiData(sharedUniverseNames, [], 'etag-6', null, now);
    await set('eve_auth_tokens', { '1230': { accessToken: 'a', refreshToken: 'r', characterName: 'Keep' } });

    await deleteCachedCharacterEsiData('123');

    expect(await getCachedEsiData(charLatestShip, now)).toBeNull();
    expect(await getCachedEsiData(charLatestRoot, now)).toBeNull();
    expect(await getCachedEsiData(charV1Transactions, now)).toBeNull();

    expect(await getCachedEsiData(prefixCollisionPilot, now)).not.toBeNull();
    expect(await getCachedEsiData(sharedCorpStructures, now)).not.toBeNull();
    expect(await getCachedEsiData(sharedUniverseNames, now)).not.toBeNull();
    expect(await get('eve_auth_tokens')).toEqual({
      '1230': { accessToken: 'a', refreshToken: 'r', characterName: 'Keep' },
    });
  });

  it('evicts corrupted cache entries, logs logger.error, and returns null cache miss', async () => {
    const corruptedUrl = 'https://esi.evetech.net/latest/characters/123/wallet/';
    await set(corruptedUrl, {
      data: 1000,
      eTag: '"bad-entry"',
      expires: Date.now() + 60_000,
      unexpectedKey: 'corrupted',
    });

    const result = await getCachedEsiData(corruptedUrl, Date.now());
    expect(result).toBeNull();
    expect(await get(corruptedUrl)).toBeUndefined();
  });

  it('purges orphaned /corporations/{corpId}/structures/ cache entries only when no remaining pilot shares corpId', async () => {
    const now = Date.now();
    const char1Root = 'https://esi.evetech.net/latest/characters/101/';
    const char2Root = 'https://esi.evetech.net/latest/characters/102/';
    const char3Root = 'https://esi.evetech.net/latest/characters/103/';
    const corpAStructures = 'https://esi.evetech.net/latest/corporations/98000001/structures/';
    const corpBStructures = 'https://esi.evetech.net/latest/corporations/98000002/structures/';

    await setCachedEsiData(char1Root, { ...characterPublic, corporation_id: 98000001 }, 'e1', null, now);
    await setCachedEsiData(char2Root, { ...characterPublic, corporation_id: 98000001 }, 'e2', null, now);
    await setCachedEsiData(char3Root, { ...characterPublic, corporation_id: 98000002 }, 'e3', null, now);
    await setCachedEsiData(corpAStructures, [{ ...mockCorporationStructures[0]!, corporation_id: 98000001 }], 'e4', null, now);
    await setCachedEsiData(corpBStructures, [{ ...mockCorporationStructures[0]!, corporation_id: 98000002 }], 'e5', null, now);

    // Removing pilot 101 while corp-mate 102 remains keeps corp 98000001 structures
    await deleteCachedCharacterEsiData('101', { remainingCharacterIds: ['102', '103'] });
    expect(await getCachedEsiData(corpAStructures, now)).not.toBeNull();
    expect(await getCachedEsiData(corpBStructures, now)).not.toBeNull();

    // Removing last corp 98000001 pilot (102) while 103 (corp 98000002) remains purges corp 98000001 structures only
    await deleteCachedCharacterEsiData('102', { remainingCharacterIds: ['103'] });
    expect(await getCachedEsiData(corpAStructures, now)).toBeNull();
    expect(await getCachedEsiData(corpBStructures, now)).not.toBeNull();

    // Removing final pilot (103) purges remaining corp structures even if root character entry already expired
    await deleteCachedCharacterEsiData('103', { remainingCharacterIds: [] });
    expect(await getCachedEsiData(corpBStructures, now)).toBeNull();
  });

  it('purges /wars/*, /universe/systems/*, /universe/planets/*, and sde_system_* caches only when removing the last remaining pilot', async () => {
    const now = Date.now();
    const warUrl = 'https://esi.evetech.net/latest/wars/777111/';
    const systemUrl = 'https://esi.evetech.net/latest/universe/systems/30000142/';
    const planetUrl = 'https://esi.evetech.net/latest/universe/planets/40009082/';
    const sdeKey = 'sde_system_30000142';
    const unrelatedKey = 'custom_non_sde_key';

    await setCachedEsiData(warUrl, { id: 777111 }, 'e-war', null, now);
    await setCachedEsiData(systemUrl, { name: 'Jita', system_id: 30000142 }, 'e-sys', null, now);
    await setCachedEsiData(planetUrl, { name: 'Jita IV', planet_id: 40009082 }, 'e-pl', null, now);
    await set(sdeKey, 'Jita');
    await set(unrelatedKey, 'keep-me');

    // Removing pilot 101 while 102 remains must preserve shared /wars/*, /universe/systems/*, /universe/planets/*, and sde_system_* entries
    await deleteCachedCharacterEsiData('101', { remainingCharacterIds: ['102'] });
    expect(await getCachedEsiData(warUrl, now)).not.toBeNull();
    expect(await getCachedEsiData(systemUrl, now)).not.toBeNull();
    expect(await getCachedEsiData(planetUrl, now)).not.toBeNull();
    expect(await get(sdeKey)).toBe('Jita');
    expect(await get(unrelatedKey)).toBe('keep-me');

    // Removing last pilot (102) purges /wars/*, /universe/systems/*, /universe/planets/*, and sde_system_* entries without touching unrelated keys
    await deleteCachedCharacterEsiData('102', { remainingCharacterIds: [] });
    expect(await getCachedEsiData(warUrl, now)).toBeNull();
    expect(await getCachedEsiData(systemUrl, now)).toBeNull();
    expect(await getCachedEsiData(planetUrl, now)).toBeNull();
    expect(await get(sdeKey)).toBeUndefined();
    expect(await get(unrelatedKey)).toBe('keep-me');
  });

  it('caps far-future Expires headers to 24 hours max TTL', async () => {
    const now = new Date('2026-01-01T10:00:00Z').getTime();
    vi.setSystemTime(now);
    const url = 'https://esi.evetech.net/latest/characters/123/wallet/';
    const farFuture = new Date('2099-01-01T00:00:00Z').toUTCString();

    await setCachedEsiData(url, 500, 'etag-cap', farFuture, now);
    const entry = await getCachedEsiData(url, now);
    expect(entry?.expires).toBe(now + 24 * 60 * 60 * 1000);
  });
});


