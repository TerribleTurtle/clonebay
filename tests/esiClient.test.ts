/* eslint-disable max-lines */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { z } from 'zod';
import { http, HttpResponse } from 'msw';
import { MAX_CONCURRENT_REQUESTS } from '../src/utils/esiQueue';
import { fetchEsi, esiAuthInterceptor, checkDailyDowntime, resetGlobalPauseForTests, getAdjustedNow, resetQueueForTests } from '../src/services/esi/esiClient';
import { addOrUpdateCharacter, getAuthDictionary } from '../src/auth/AuthRepository';
import { OAuthExpiredError } from '../src/errors/AuthErrors';
import { setCachedEsiData, getCachedEsiData } from '../src/services/esi/esiCache';
import { EveSsoJwtPayloadSchema } from '../src/schemas/auth';
import { LiveCharacterEsiService } from '../src/services/esi/live/LiveCharacterEsiService';
import { LiveUniverseEsiService } from '../src/services/esi/live/LiveUniverseEsiService';
import { EsiFetcher } from '../src/services/esi/live/EsiFetcher';
import { EsiCorporationStructureSchema } from '../src/schemas/esi/corporation';
import { clear as idbClear, get as idbGet } from 'idb-keyval';
import { server } from './setup';
import mockSkillQueue from './fixtures/mockSkillQueue.json';
import mockOauth from './fixtures/mockOauth.json';
import mockCharacterPublic from './fixtures/character_public.json';
import mockCorporationStructures from './fixtures/mockCorporationStructures.json';

const MOCK_YEAR = 2023;
const DOWNTIME_HOUR = 11;
const DOWNTIME_MINUTE = 5;
const NON_DOWNTIME_HOUR = 12;

function cloneSkillQueueEntry(overrides: Partial<(typeof mockSkillQueue)[number]> = {}) {
  const baseSkill = mockSkillQueue[0];
  if (!baseSkill) {
    throw new Error('Missing mockSkillQueue[0] fixture');
  }
  return { ...baseSkill, ...overrides };
}

function cloneOauthResponse(overrides: Partial<typeof mockOauth> = {}) {
  return { ...mockOauth, ...overrides };
}

function buildValidRefreshJwt(characterId: string, tag: string): string {
  const segment = mockOauth.access_token.split('.')[1];
  if (!segment) {
    throw new Error('Invalid mockOauth.access_token JWT fixture');
  }
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
  const basePayload = EveSsoJwtPayloadSchema.parse(JSON.parse(atob(padded)));
  const header = btoa(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = btoa(
    JSON.stringify({
      ...basePayload,
      iss: 'login.eveonline.com',
      sub: `CHARACTER:EVE:${characterId}`,
      azp: 'test-client-id',
      aud: ['test-client-id', 'EVE Online'],
      exp: Math.floor(Date.now() / 1000) + 1200,
      jti: tag,
    })
  );
  return `${header}.${payload}.${btoa('signature')}`;
}

describe('ESI Client', () => {
  beforeEach(async () => {
    resetGlobalPauseForTests();
    resetQueueForTests();
    vi.stubEnv('NEXT_PUBLIC_EVE_CLIENT_ID', 'test-client-id');
    await idbClear();
    vi.useFakeTimers({ toFake: ['Date'] });
  });

  afterEach(async () => {
    vi.useRealTimers();
    vi.clearAllMocks();
    vi.unstubAllEnvs();
    await idbClear();
    resetQueueForTests();
  });

  it('should return Offline status during Daily Downtime (11:00-11:15 UTC)', async () => {
    // Mock time to 11:05 UTC
    const date = new Date(Date.UTC(MOCK_YEAR, 1, 1, DOWNTIME_HOUR, DOWNTIME_MINUTE, 0));
    vi.setSystemTime(date);

    expect(checkDailyDowntime()).toBe(true);

    const result = await fetchEsi({
      url: 'https://esi.evetech.net/latest/characters/2112345678/skillqueue/',
      accessToken: 'dummy-token',
      characterId: '2112345678',
      schema: z.unknown()
    });

    expect(result.status).toBe('Offline');
    expect(result.data).toBeNull();
  });

  it('should pause all requests when X-Esi-Error-Limit-Remain drops below 20', async () => {
    const date = new Date(Date.UTC(MOCK_YEAR, 1, 1, NON_DOWNTIME_HOUR, 0, 0));
    vi.setSystemTime(date);

    server.use(
      http.get('https://esi.evetech.net/latest/characters/2112345678/skillqueue/', () => {
        return HttpResponse.json([cloneSkillQueueEntry({ skill_id: 3436 })], {
          headers: { 'X-Esi-Error-Limit-Remain': '15' }
        });
      })
    );

    const result1 = await fetchEsi({
      url: 'https://esi.evetech.net/latest/characters/2112345678/skillqueue/',
      accessToken: 'dummy-token',
      characterId: '2112345678',
      schema: z.unknown()
    });

    expect(result1.status).toBe('Green');

    const result2 = await fetchEsi({
      url: 'https://esi.evetech.net/latest/characters/2112345678/industry/jobs/',
      accessToken: 'dummy-token',
      characterId: '2112345678',
      schema: z.unknown()
    });

    expect(result2.status).toBe('Offline');
  });

  it('should refresh token on 401 and retry the request', async () => {
    const date = new Date(Date.UTC(MOCK_YEAR, 1, 1, NON_DOWNTIME_HOUR, 0, 0));
    vi.setSystemTime(date);

    await addOrUpdateCharacter('2112345678', {
      accessToken: 'old-token',
      refreshToken: 'valid-refresh-token',
      characterName: 'Test Char'
    });

    const expectedQueue = [cloneSkillQueueEntry({ skill_id: 3437 })];
    let attempt = 0;
    server.use(
      http.get('https://esi.evetech.net/latest/characters/2112345678/skillqueue/', () => {
        attempt++;
        if (attempt === 1) {
          return new HttpResponse(null, { status: 401 });
        }
        return HttpResponse.json(expectedQueue, {
          headers: { 'X-Esi-Error-Limit-Remain': '100' }
        });
      }),
      http.post('https://login.eveonline.com/v2/oauth/token', () => {
        return HttpResponse.json(cloneOauthResponse({ access_token: buildValidRefreshJwt('2112345678', 'new-token'), refresh_token: 'new-refresh-token' }));
      })
    );

    const result = await fetchEsi({
      url: 'https://esi.evetech.net/latest/characters/2112345678/skillqueue/',
      accessToken: 'old-token',
      characterId: '2112345678',
      schema: z.unknown()
    });

    expect(result.status).toBe('Green');
    expect(result.data).toEqual(expectedQueue);
    expect(attempt).toBe(2);
  });

  it('should correct clock drift when Date header is present', async () => {
    const localTime = new Date(Date.UTC(MOCK_YEAR, 1, 1, NON_DOWNTIME_HOUR, 0, 0));
    vi.setSystemTime(localTime);

    // Server time is 5 minutes ahead
    const serverTime = new Date(localTime.getTime() + 5 * 60 * 1000);

    server.use(
      http.get('https://esi.evetech.net/latest/characters/2112345678/skillqueue/', () => {
        return HttpResponse.json([], {
          headers: { 'Date': serverTime.toUTCString() }
        });
      })
    );

    await fetchEsi({
      url: 'https://esi.evetech.net/latest/characters/2112345678/skillqueue/',
      accessToken: 'dummy-token',
      characterId: '2112345678',
      schema: z.unknown()
    });

    const adjustedNow = getAdjustedNow();
    expect(adjustedNow).toBeGreaterThan(localTime.getTime());
    expect(adjustedNow).toBeCloseTo(serverTime.getTime(), -2); // close to server time
  });

  it(`should enforce MAX_CONCURRENT_REQUESTS = ${MAX_CONCURRENT_REQUESTS}`, async () => {
    const date = new Date(Date.UTC(MOCK_YEAR, 1, 1, NON_DOWNTIME_HOUR, 0, 0));
    vi.setSystemTime(date);

    let handlerCalls = 0;
    
    // Create a promise to artificially delay MSW response
    let unblockRequests: () => void;
    const blockPromise = new Promise<void>(resolve => {
      unblockRequests = resolve;
    });

    server.use(
      http.get('https://esi.evetech.net/latest/characters/2112345678/skillqueue/', async () => {
        handlerCalls++;
        await blockPromise;
        return HttpResponse.json([cloneSkillQueueEntry({ skill_id: 3436 + handlerCalls })]);
      })
    );

    const totalRequests = MAX_CONCURRENT_REQUESTS + 1;
    const requests = Array.from({ length: totalRequests }).map(() => fetchEsi({
      url: 'https://esi.evetech.net/latest/characters/2112345678/skillqueue/',
      accessToken: 'dummy-token',
      characterId: '2112345678',
      schema: z.unknown()
    }));

    await new Promise(resolve => setTimeout(resolve, 50));
    
    expect(handlerCalls).toBe(MAX_CONCURRENT_REQUESTS);

    unblockRequests!();

    await new Promise(resolve => setTimeout(resolve, 100));

    await Promise.all(requests);

    expect(handlerCalls).toBe(totalRequests);
  });

  it('should handle HTTP 304 Not Modified when cached data is available', async () => {
    const date = new Date(Date.UTC(MOCK_YEAR, 1, 1, NON_DOWNTIME_HOUR, 0, 0));
    vi.setSystemTime(date);

    const cachedQueue = [cloneSkillQueueEntry()];
    await setCachedEsiData(
      'https://esi.evetech.net/latest/characters/2112345678/skillqueue/',
      cachedQueue,
      '"my-etag"',
      new Date(date.getTime() - 1000).toUTCString(),
      date.getTime()
    );

    server.use(
      http.get('https://esi.evetech.net/latest/characters/2112345678/skillqueue/', ({ request }) => {
        if (request.headers.get('If-None-Match') === '"my-etag"') {
          return new HttpResponse(null, { status: 304 });
        }
        return HttpResponse.json([]);
      })
    );

    const result = await fetchEsi({
      url: 'https://esi.evetech.net/latest/characters/2112345678/skillqueue/',
      accessToken: 'dummy-token',
      characterId: '2112345678',
      schema: z.unknown()
    });

    expect(result.status).toBe('Green');
    expect(result.cached).toBe(true);
    expect(result.data).toEqual(cachedQueue);
  });

  it('Evil Test: Infinite 401 Loop Guard should throw loudly', async () => {
    const date = new Date(Date.UTC(MOCK_YEAR, 1, 1, NON_DOWNTIME_HOUR, 0, 0));
    vi.setSystemTime(date);

    await addOrUpdateCharacter('2112345678', {
      accessToken: 'old-token',
      refreshToken: 'valid-refresh-token',
      characterName: 'Test Char'
    });

    server.use(
      http.get('https://esi.evetech.net/latest/characters/2112345678/skillqueue/', () => {
        return new HttpResponse(null, { status: 401 });
      }),
      http.post('https://login.eveonline.com/v2/oauth/token', () => {
        return new HttpResponse(null, { status: 401 }); // Refresh ALSO returns 401
      })
    );

    await expect(fetchEsi({
      url: 'https://esi.evetech.net/latest/characters/2112345678/skillqueue/',
      accessToken: 'old-token',
      characterId: '2112345678',
      schema: z.unknown()
    })).rejects.toThrow('ESI OAuth Refresh failed with status 401');
  });

  it('Evil Test: Phantom 304 Attack should fail cleanly', async () => {
    const date = new Date(Date.UTC(MOCK_YEAR, 1, 1, NON_DOWNTIME_HOUR, 0, 0));
    vi.setSystemTime(date);

    // Ensure cache is empty
    await idbClear();

    server.use(
      http.get('https://esi.evetech.net/latest/characters/2112345678/skillqueue/', () => {
        return new HttpResponse(null, { status: 304, statusText: 'Not Modified' }); // Network incorrectly returns 304
      })
    );

    await expect(fetchEsi({
      url: 'https://esi.evetech.net/latest/characters/2112345678/skillqueue/',
      accessToken: 'dummy-token',
      characterId: '2112345678',
      schema: z.unknown()
    })).rejects.toThrow('ESI request failed with status 304: Not Modified');
  });

  it('injects fresher accessToken from AuthRepository before sending request to avoid 401s', async () => {
    const date = new Date(Date.UTC(MOCK_YEAR, 1, 1, NON_DOWNTIME_HOUR, 0, 0));
    vi.setSystemTime(date);

    await addOrUpdateCharacter('2112345678', {
      accessToken: 'idb-fresh-token',
      refreshToken: 'valid-refresh',
      characterName: 'Test Char',
    });

    const expectedQueue = [cloneSkillQueueEntry({ skill_id: 9001 })];
    let esiCalls = 0;
    let oauthCalls = 0;
    server.use(
      http.get('https://esi.evetech.net/latest/characters/2112345678/skillqueue/', ({ request }) => {
        esiCalls++;
        if (request.headers.get('Authorization') !== 'Bearer idb-fresh-token') {
          return new HttpResponse(null, { status: 401 });
        }
        return HttpResponse.json(expectedQueue);
      }),
      http.post('https://login.eveonline.com/v2/oauth/token', () => {
        oauthCalls++;
        return HttpResponse.json(cloneOauthResponse({ access_token: buildValidRefreshJwt('2112345678', 'unexpected-refresh') }));
      })
    );

    const result = await fetchEsi({
      url: 'https://esi.evetech.net/latest/characters/2112345678/skillqueue/',
      accessToken: 'stale-caller-token',
      characterId: '2112345678',
      schema: z.unknown(),
    });

    expect(result.status).toBe('Green');
    expect(result.data).toEqual(expectedQueue);
    expect(esiCalls).toBe(1);
    expect(oauthCalls).toBe(0);
  });

  it('forces one real refresh when a fast-path retry still returns 401', async () => {
    const date = new Date(Date.UTC(MOCK_YEAR, 1, 1, NON_DOWNTIME_HOUR, 0, 0));
    vi.setSystemTime(date);

    await addOrUpdateCharacter('2112345678', {
      accessToken: 'token-v1',
      refreshToken: 'refresh-v1',
      characterName: 'Test Char',
    });

    const expectedQueue = [cloneSkillQueueEntry({ skill_id: 7777 })];
    const forcedFreshV3 = buildValidRefreshJwt('2112345678', 'forced-fresh-v3');
    let esiAttempts = 0;
    let oauthCalls = 0;
    server.use(
      http.get('https://esi.evetech.net/latest/characters/2112345678/skillqueue/', async ({ request }) => {
        esiAttempts++;
        const authHeader = request.headers.get('Authorization');
        if (esiAttempts === 1 && authHeader === 'Bearer token-v1') {
          // Concurrent update writes an intermediate token that will ALSO get 401
          await addOrUpdateCharacter('2112345678', {
            accessToken: 'fastpath-token-v2',
            refreshToken: 'refresh-v2',
            characterName: 'Test Char',
          });
          return new HttpResponse(null, { status: 401 });
        }
        if (esiAttempts === 2 && authHeader === 'Bearer fastpath-token-v2') {
          return new HttpResponse(null, { status: 401 });
        }
        if (esiAttempts === 3 && authHeader === `Bearer ${forcedFreshV3}`) {
          return HttpResponse.json(expectedQueue);
        }
        return new HttpResponse(null, { status: 401 });
      }),
      http.post('https://login.eveonline.com/v2/oauth/token', () => {
        oauthCalls++;
        return HttpResponse.json(
          cloneOauthResponse({
            access_token: forcedFreshV3,
            refresh_token: 'refresh-v3',
          })
        );
      })
    );

    const result = await fetchEsi({
      url: 'https://esi.evetech.net/latest/characters/2112345678/skillqueue/',
      accessToken: 'token-v1',
      characterId: '2112345678',
      schema: z.unknown(),
    });

    expect(result.status).toBe('Green');
    expect(result.data).toEqual(expectedQueue);
    expect(esiAttempts).toBe(3);
    expect(oauthCalls).toBe(1);
    expect((await getAuthDictionary())['2112345678']?.accessToken).toBe(forcedFreshV3);
  });

  it('surfaces OAuthExpiredError when forced refresh after fast-path 401 fails with invalid_grant', async () => {
    const date = new Date(Date.UTC(MOCK_YEAR, 1, 1, NON_DOWNTIME_HOUR, 0, 0));
    vi.setSystemTime(date);

    await addOrUpdateCharacter('2112345678', {
      accessToken: 'token-v1',
      refreshToken: 'refresh-v1',
      characterName: 'Test Char',
    });

    let esiAttempts = 0;
    server.use(
      http.get('https://esi.evetech.net/latest/characters/2112345678/skillqueue/', async () => {
        esiAttempts++;
        if (esiAttempts === 1) {
          await addOrUpdateCharacter('2112345678', {
            accessToken: 'fastpath-token-v2',
            refreshToken: 'expired-refresh-v2',
            characterName: 'Test Char',
          });
        }
        return new HttpResponse(null, { status: 401 });
      }),
      http.post('https://login.eveonline.com/v2/oauth/token', () => {
        return HttpResponse.json({ error: 'invalid_grant' }, { status: 400 });
      })
    );

    await expect(
      fetchEsi({
        url: 'https://esi.evetech.net/latest/characters/2112345678/skillqueue/',
        accessToken: 'token-v1',
        characterId: '2112345678',
        schema: z.unknown(),
      })
    ).rejects.toBeInstanceOf(OAuthExpiredError);
  });

  it('throws loudly on persistent 401 even when token refresh returns 200 OK', async () => {
    const date = new Date(Date.UTC(MOCK_YEAR, 1, 1, NON_DOWNTIME_HOUR, 0, 0));
    vi.setSystemTime(date);

    await addOrUpdateCharacter('2112345678', {
      accessToken: 'old-token',
      refreshToken: 'valid-refresh',
      characterName: 'Test Char',
    });

    let esiAttempts = 0;
    let oauthCalls = 0;
    server.use(
      http.get('https://esi.evetech.net/latest/characters/2112345678/skillqueue/', () => {
        esiAttempts++;
        return new HttpResponse(null, { status: 401 });
      }),
      http.post('https://login.eveonline.com/v2/oauth/token', () => {
        oauthCalls++;
        return HttpResponse.json(
          cloneOauthResponse({
            access_token: buildValidRefreshJwt('2112345678', 'still-rejected-token'),
            refresh_token: 'new-refresh',
          })
        );
      })
    );

    await expect(
      fetchEsi({
        url: 'https://esi.evetech.net/latest/characters/2112345678/skillqueue/',
        accessToken: 'old-token',
        characterId: '2112345678',
        schema: z.unknown(),
      })
    ).rejects.toThrow('ESI request failed with status 401');

    expect(esiAttempts).toBe(2);
    expect(oauthCalls).toBe(1);
  });

  it('recovers when IDB rotates during Web Lock wait without unlocked fast-path TOCTOU', async () => {
    const date = new Date(Date.UTC(MOCK_YEAR, 1, 1, NON_DOWNTIME_HOUR, 0, 0));
    vi.setSystemTime(date);

    const baseSkill = mockSkillQueue[0];
    if (!baseSkill) {
      throw new Error('Missing mockSkillQueue[0] fixture');
    }
    const expectedQueue = [{ ...baseSkill, skill_id: 3436 }];

    await addOrUpdateCharacter('2112345678', {
      accessToken: 'token-v1',
      refreshToken: 'refresh-v1',
      characterName: 'Test Char',
    });

    const originalLocks = navigator.locks;
    let lockAcquisitions = 0;
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: {
        request: async (
          _name: string,
          optionsOrCallback: LockOptions | (() => Promise<unknown>),
          maybeCallback?: () => Promise<unknown>
        ) => {
          lockAcquisitions++;
          if (lockAcquisitions === 1) {
            // Rotate IDB ONLY when the lock is acquired (after any unlocked pre-read would have seen token-v1)
            await addOrUpdateCharacter('2112345678', {
              accessToken: 'lock-rotated-stale-v2',
              refreshToken: 'refresh-v2',
              characterName: 'Test Char',
            });
          }
          const cb =
            typeof optionsOrCallback === 'function' ? optionsOrCallback : maybeCallback;
          if (!cb) {
            throw new Error('Missing lock callback');
          }
          return cb();
        },
      },
    });

    const freshNetworkV3 = buildValidRefreshJwt('2112345678', 'fresh-network-v3');
    let esiAttempts = 0;
    let oauthCalls = 0;
    server.use(
      http.get('https://esi.evetech.net/latest/characters/2112345678/skillqueue/', ({ request }) => {
        esiAttempts++;
        const auth = request.headers.get('Authorization');
        if (auth === `Bearer ${freshNetworkV3}`) {
          return HttpResponse.json(expectedQueue);
        }
        return new HttpResponse(null, { status: 401 });
      }),
      http.post('https://login.eveonline.com/v2/oauth/token', () => {
        oauthCalls++;
        return HttpResponse.json({
          ...mockOauth,
          access_token: freshNetworkV3,
          refresh_token: 'refresh-v3',
        });
      })
    );

    try {
      const result = await fetchEsi({
        url: 'https://esi.evetech.net/latest/characters/2112345678/skillqueue/',
        accessToken: 'token-v1',
        characterId: '2112345678',
        schema: z.unknown(),
      });

      expect(result.status).toBe('Green');
      expect(result.data).toEqual(expectedQueue);
      expect(esiAttempts).toBe(3);
      expect(oauthCalls).toBe(1);
    } finally {
      Object.defineProperty(navigator, 'locks', {
        configurable: true,
        value: originalLocks,
      });
    }
  });

  it('prevents forceRefresh stampedes across staggered fast-path 401 retries', async () => {
    const date = new Date(Date.UTC(MOCK_YEAR, 1, 1, NON_DOWNTIME_HOUR, 0, 0));
    vi.setSystemTime(date);

    const baseSkill = mockSkillQueue[0];
    if (!baseSkill) {
      throw new Error('Missing mockSkillQueue[0] fixture');
    }
    const expectedQueue = [{ ...baseSkill }];

    await addOrUpdateCharacter('2112345678', {
      accessToken: 'token-v1',
      refreshToken: 'refresh-v1',
      characterName: 'Test Char',
    });

    let releaseSecondFastPath401!: () => void;
    const secondFastPathGate = new Promise<void>((resolve) => {
      releaseSecondFastPath401 = resolve;
    });

    const freshV3 = buildValidRefreshJwt('2112345678', 'fresh-v3');
    let fastPathCalls = 0;
    let oauthCalls = 0;
    server.use(
      http.get('https://esi.evetech.net/latest/characters/2112345678/skillqueue/', async ({ request }) => {
        const auth = request.headers.get('Authorization');
        if (auth === 'Bearer token-v1') {
          await addOrUpdateCharacter('2112345678', {
            accessToken: 'fastpath-v2',
            refreshToken: 'refresh-v2',
            characterName: 'Test Char',
          });
          return new HttpResponse(null, { status: 401 });
        }
        if (auth === 'Bearer fastpath-v2') {
          return new HttpResponse(null, { status: 401 });
        }
        if (auth === `Bearer ${freshV3}`) {
          return HttpResponse.json(expectedQueue);
        }
        return new HttpResponse(null, { status: 401 });
      }),
      http.get('https://esi.evetech.net/latest/characters/2112345678/orders/', async ({ request }) => {
        const auth = request.headers.get('Authorization');
        if (auth === 'Bearer token-v1') {
          return new HttpResponse(null, { status: 401 });
        }
        if (auth === 'Bearer fastpath-v2') {
          fastPathCalls++;
          await secondFastPathGate;
          return new HttpResponse(null, { status: 401 });
        }
        if (auth === `Bearer ${freshV3}`) {
          return HttpResponse.json([]);
        }
        return new HttpResponse(null, { status: 401 });
      }),
      http.post('https://login.eveonline.com/v2/oauth/token', () => {
        oauthCalls++;
        return HttpResponse.json({
          ...mockOauth,
          access_token: buildValidRefreshJwt('2112345678', `fresh-v${oauthCalls + 2}`),
          refresh_token: `refresh-v${oauthCalls + 2}`,
        });
      })
    );

    const reqA = fetchEsi({
      url: 'https://esi.evetech.net/latest/characters/2112345678/skillqueue/',
      accessToken: 'token-v1',
      characterId: '2112345678',
      schema: z.unknown(),
    });
    const reqB = fetchEsi({
      url: 'https://esi.evetech.net/latest/characters/2112345678/orders/',
      accessToken: 'token-v1',
      characterId: '2112345678',
      schema: z.unknown(),
    });

    const resA = await reqA;
    expect(resA.status).toBe('Green');
    expect(oauthCalls).toBe(1);
    expect(fastPathCalls).toBe(1);

    // Release reqB's fastpath-v2 401 AFTER reqA already wrote fresh-v3 to IDB
    releaseSecondFastPath401();
    const resB = await reqB;
    expect(resB.status).toBe('Green');
    // Must reuse fresh-v3 without triggering a second forced OAuth token rotation
    expect(oauthCalls).toBe(1);
  });

  it('runs esiRetryInterceptor on post-401 retried requests via per-step HttpClient dispatch', async () => {
    const date = new Date(Date.UTC(MOCK_YEAR, 1, 1, NON_DOWNTIME_HOUR, 0, 0));
    vi.setSystemTime(date);

    const baseSkill = mockSkillQueue[0];
    if (!baseSkill) {
      throw new Error('Missing mockSkillQueue[0] fixture');
    }
    const expectedQueue = [{ ...baseSkill }];

    await addOrUpdateCharacter('2112345678', {
      accessToken: 'expired-token',
      refreshToken: 'valid-refresh',
      characterName: 'Test Char',
    });

    const refreshedToken = buildValidRefreshJwt('2112345678', 'refreshed-token');
    let esiAttempts = 0;
    server.use(
      http.get('https://esi.evetech.net/latest/characters/2112345678/skillqueue/', ({ request }) => {
        esiAttempts++;
        const auth = request.headers.get('Authorization');
        if (esiAttempts === 1 && auth === 'Bearer expired-token') {
          return new HttpResponse(null, { status: 401 });
        }
        if (esiAttempts === 2 && auth === `Bearer ${refreshedToken}`) {
          return new HttpResponse(null, { status: 503 });
        }
        if (esiAttempts === 3 && auth === `Bearer ${refreshedToken}`) {
          return HttpResponse.json(expectedQueue);
        }
        return new HttpResponse(null, { status: 500 });
      }),
      http.post('https://login.eveonline.com/v2/oauth/token', () => {
        return HttpResponse.json({
          ...mockOauth,
          access_token: refreshedToken,
          refresh_token: 'rotated-refresh',
        });
      })
    );

    const result = await fetchEsi(
      {
        url: 'https://esi.evetech.net/latest/characters/2112345678/skillqueue/',
        accessToken: 'expired-token',
        characterId: '2112345678',
        schema: z.unknown(),
      },
      1
    );

    expect(result.status).toBe('Green');
    expect(result.data).toEqual(expectedQueue);
    expect(esiAttempts).toBe(3);
  });

  it('applies esiRateLimitInterceptor clock drift and error-limit pause on 4xx throws and 401s', async () => {
    const localTime = new Date(Date.UTC(MOCK_YEAR, 1, 1, NON_DOWNTIME_HOUR, 0, 0));
    vi.setSystemTime(localTime);
    const serverTime = new Date(localTime.getTime() + 3 * 60 * 1000);

    server.use(
      http.get('https://esi.evetech.net/latest/characters/2112345678/skillqueue/', () => {
        return new HttpResponse(null, {
          status: 404,
          headers: {
            Date: serverTime.toUTCString(),
            'X-Esi-Error-Limit-Remain': '12',
          },
        });
      })
    );

    await expect(
      fetchEsi({
        url: 'https://esi.evetech.net/latest/characters/2112345678/skillqueue/',
        accessToken: 'dummy-token',
        characterId: '2112345678',
        schema: z.unknown(),
      })
    ).rejects.toThrow('ESI request failed with status 404');

    expect(getAdjustedNow()).toBeCloseTo(serverTime.getTime(), -2);

    const pausedFollowUp = await fetchEsi({
      url: 'https://esi.evetech.net/latest/characters/2112345678/orders/',
      accessToken: 'dummy-token',
      characterId: '2112345678',
      schema: z.unknown(),
    });
    expect(pausedFollowUp.status).toBe('Offline');
    expect(pausedFollowUp.data).toBeNull();
  });

  it('bypasses esiCacheInterceptor for POST /latest/universe/names/ requests with distinct bodies', async () => {
    const date = new Date(Date.UTC(MOCK_YEAR, 1, 1, NON_DOWNTIME_HOUR, 0, 0));
    vi.setSystemTime(date);

    const namesUrl = 'https://esi.evetech.net/latest/universe/names/';
    let postCount = 0;
    server.use(
      http.post(namesUrl, async ({ request }) => {
        postCount++;
        const ids = await z.array(z.number()).parseAsync(await request.json());
        return HttpResponse.json(
          ids.map((id) => ({ id, name: `Resolved-${id}`, category: 'character' })),
          {
            headers: {
              ETag: `"etag-${postCount}"`,
              Expires: new Date(date.getTime() + 5 * 60 * 1000).toUTCString(),
            },
          }
        );
      })
    );

    const batchOne = await fetchEsi({
      url: namesUrl,
      method: 'POST',
      body: [90000001],
      accessToken: '',
      characterId: '',
      schema: z.array(z.object({ id: z.number(), name: z.string(), category: z.string() })),
    });
    const batchTwo = await fetchEsi({
      url: namesUrl,
      method: 'POST',
      body: [90000002],
      accessToken: '',
      characterId: '',
      schema: z.array(z.object({ id: z.number(), name: z.string(), category: z.string() })),
    });

    expect(postCount).toBe(2);
    expect(batchOne.cached).toBe(false);
    expect(batchTwo.cached).toBe(false);
    expect(batchOne.data).toEqual([{ id: 90000001, name: 'Resolved-90000001', category: 'character' }]);
    expect(batchTwo.data).toEqual([{ id: 90000002, name: 'Resolved-90000002', category: 'character' }]);
    expect(await getCachedEsiData(namesUrl, date.getTime())).toBeNull();
  });

  it('rejects untrusted non-esi.evetech.net URLs before sending credentials', async () => {
    const date = new Date(Date.UTC(MOCK_YEAR, 1, 1, NON_DOWNTIME_HOUR, 0, 0));
    vi.setSystemTime(date);

    for (const badUrl of [
      'http://esi.evetech.net/latest/status/',
      'https://esi.evetech.net.attacker.example/latest/status/',
      'https://esi.evetech.net@attacker.example/latest/status/',
    ]) {
      await expect(
        fetchEsi({
          url: badUrl,
          accessToken: 'secret-bearer-token',
          characterId: '2112345678',
          schema: z.unknown(),
        })
      ).rejects.toThrow(/origin|URL/i);
    }
  });

  it('strips pre-existing Authorization header when accessToken is empty and skips 401 token refresh on public endpoints', async () => {
    const date = new Date(Date.UTC(MOCK_YEAR, 1, 1, NON_DOWNTIME_HOUR, 0, 0));
    vi.setSystemTime(date);

    await addOrUpdateCharacter('2112345678', {
      accessToken: 'stored-secret-token',
      refreshToken: 'stored-refresh-token',
      characterName: 'Test Char',
    });

    let forwardedHeaders: Record<string, string> | undefined;
    await esiAuthInterceptor(
      {
        url: 'https://esi.evetech.net/latest/characters/2112345678/',
        headers: { Authorization: 'Bearer leaked-header', authorization: 'Bearer leaked-lower' },
        context: { accessToken: '', characterId: '' },
      },
      async (forwardedReq) => {
        forwardedHeaders = forwardedReq.headers;
        return {
          status: 200,
          headers: new Headers(),
          data: {},
          cached: false,
          esiStatus: 'Green',
        };
      }
    );

    expect(forwardedHeaders?.['Authorization']).toBeUndefined();
    expect(forwardedHeaders?.['authorization']).toBeUndefined();

    let oauthCalls = 0;
    let publicCalls = 0;
    server.use(
      http.get('https://esi.evetech.net/latest/characters/2112345678/', ({ request }) => {
        publicCalls++;
        expect(request.headers.get('Authorization')).toBeNull();
        return new HttpResponse(null, { status: 401 });
      }),
      http.post('https://login.eveonline.com/v2/oauth/token', () => {
        oauthCalls++;
        return HttpResponse.json(cloneOauthResponse());
      })
    );

    const liveCharService = new LiveCharacterEsiService(new EsiFetcher());
    await expect(liveCharService.getPublicCharacterInfo('2112345678')).rejects.toThrow(
      'ESI request failed with status 401'
    );
    expect(publicCalls).toBe(1);
    expect(oauthCalls).toBe(0);

    server.use(
      http.get('https://esi.evetech.net/latest/characters/2112345678/', ({ request }) => {
        expect(request.headers.get('Authorization')).toBeNull();
        return HttpResponse.json({ ...mockCharacterPublic });
      })
    );
    const okPublic = await liveCharService.getPublicCharacterInfo('2112345678');
    expect(okPublic?.status).toBe('Green');
  });

  it('handles HTML 502/420 responses without SyntaxError and pauses queued burst requests when error limit drops below 20', async () => {
    const date = new Date(Date.UTC(MOCK_YEAR, 1, 1, NON_DOWNTIME_HOUR, 0, 0));
    vi.setSystemTime(date);

    let attempts502 = 0;
    server.use(
      http.get('https://esi.evetech.net/latest/characters/2112345678/wallet/', () => {
        attempts502++;
        return new HttpResponse('<html>502 Bad Gateway</html>', {
          status: 502,
          headers: { 'Content-Type': 'text/html' },
        });
      })
    );
    await expect(
      fetchEsi(
        {
          url: 'https://esi.evetech.net/latest/characters/2112345678/wallet/',
          accessToken: 'dummy-token',
          characterId: '2112345678',
          schema: z.number(),
        },
        0
      )
    ).rejects.toThrow('ESI request failed with status 502 after retries.');
    expect(attempts502).toBe(1);

    // HTTP 420 HTML body triggers global pause and returns Offline
    server.use(
      http.get('https://esi.evetech.net/latest/characters/2112345678/location/', () => {
        return new HttpResponse('<html>Error limited</html>', {
          status: 420,
          headers: { 'X-Esi-Error-Limit-Reset': '30' },
        });
      })
    );
    const res420 = await fetchEsi({
      url: 'https://esi.evetech.net/latest/characters/2112345678/location/',
      accessToken: 'dummy-token',
      characterId: '2112345678',
      schema: z.unknown(),
    });
    expect(res420.status).toBe('Offline');
    expect(res420.data).toBeNull();

    resetGlobalPauseForTests();
    resetQueueForTests();

    // Mid-burst pause: queued requests > MAX_CONCURRENT_REQUESTS must not hit network once first response triggers pause
    let burstHits = 0;
    let releaseFirst!: () => void;
    const firstGate = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });
    server.use(
      http.get('https://esi.evetech.net/latest/characters/2112345678/planets/:id/', async ({ params }) => {
        burstHits++;
        if (params['id'] === '1') {
          await firstGate;
          return HttpResponse.json({ ok: true }, { headers: { 'X-Esi-Error-Limit-Remain': '10' } });
        }
        await firstGate;
        return HttpResponse.json({ ok: true });
      })
    );

    const burstPromises = Array.from({ length: MAX_CONCURRENT_REQUESTS + 2 }, (_, idx) =>
      fetchEsi({
        url: `https://esi.evetech.net/latest/characters/2112345678/planets/${idx + 1}/`,
        accessToken: 'dummy-token',
        characterId: '2112345678',
        schema: z.unknown(),
      })
    );

    await vi.waitFor(() => {
      expect(burstHits).toBe(MAX_CONCURRENT_REQUESTS);
    });
    releaseFirst();

    const burstResults = await Promise.all(burstPromises);
    expect(burstHits).toBe(MAX_CONCURRENT_REQUESTS);
    expect(burstResults[MAX_CONCURRENT_REQUESTS]?.status).toBe('Offline');
    expect(burstResults[MAX_CONCURRENT_REQUESTS + 1]?.status).toBe('Offline');
  });

  it('validates schema before caching, rejects unexpected null 200, evicts corrupt cache on ZodError, and refreshes ETag on 304', async () => {
    const date = new Date(Date.UTC(MOCK_YEAR, 1, 1, NON_DOWNTIME_HOUR, 0, 0));
    vi.setSystemTime(date);

    const url = 'https://esi.evetech.net/latest/characters/2112345678/wallet/';
    server.use(
      http.get(url, () => HttpResponse.json({ invalid: 'not-a-number' }, { headers: { ETag: '"bad"' } }))
    );

    await expect(
      fetchEsi({
        url,
        accessToken: 'dummy-token',
        characterId: '2112345678',
        schema: z.number(),
      })
    ).rejects.toThrow(z.ZodError);
    // Must NOT cache invalid response
    expect(await idbGet(url)).toBeUndefined();

    // 200 with null body must be rejected by non-nullable schema
    server.use(http.get(url, () => new HttpResponse('', { status: 200 })));
    await expect(
      fetchEsi({
        url,
        accessToken: 'dummy-token',
        characterId: '2112345678',
        schema: z.number(),
      })
    ).rejects.toThrow(z.ZodError);

    // 304 must persist refreshed ETag header
    await setCachedEsiData(
      url,
      12345,
      '"etag-old"',
      new Date(date.getTime() - 1000).toUTCString(),
      date.getTime()
    );
    server.use(
      http.get(url, ({ request }) => {
        if (request.headers.get('If-None-Match') === '"etag-old"') {
          return new HttpResponse(null, {
            status: 304,
            headers: {
              ETag: '"etag-new"',
              Expires: new Date(date.getTime() + 60_000).toUTCString(),
            },
          });
        }
        return HttpResponse.json(99999);
      })
    );

    const revalidated = await fetchEsi({
      url,
      accessToken: 'dummy-token',
      characterId: '2112345678',
      schema: z.number(),
    });
    expect(revalidated.data).toBe(12345);
    expect((await getCachedEsiData(url, date.getTime()))?.eTag).toBe('"etag-new"');

    // Corrupt unexpired AND corrupt expired-ETag cache entries must self-heal without sending If-None-Match
    await setCachedEsiData(
      url,
      'corrupt-string-not-number',
      '"etag-corrupt"',
      new Date(date.getTime() - 1000).toUTCString(),
      date.getTime()
    );
    let sawIfNoneMatch = false;
    server.use(
      http.get(url, ({ request }) => {
        if (request.headers.get('If-None-Match')) {
          sawIfNoneMatch = true;
          return new HttpResponse(null, { status: 304 });
        }
        return HttpResponse.json(54321, {
          headers: {
            ETag: '"etag-healed"',
            Expires: new Date(date.getTime() + 60_000).toUTCString(),
          },
        });
      })
    );

    const healed = await fetchEsi({
      url,
      accessToken: 'dummy-token',
      characterId: '2112345678',
      schema: z.number(),
    });
    expect(sawIfNoneMatch).toBe(false);
    expect(healed.data).toBe(54321);
    expect((await getCachedEsiData(url, date.getTime()))?.eTag).toBe('"etag-healed"');
  });

  it('evicts stale cached page 1 and retries cleanly when a paginated collection shrinks (page 2 returns 404)', async () => {
    const date = new Date(Date.UTC(MOCK_YEAR, 1, 1, NON_DOWNTIME_HOUR, 0, 0));
    vi.setSystemTime(date);

    const baseStructure = EsiCorporationStructureSchema.parse(mockCorporationStructures[0]);
    const struct1 = { ...baseStructure, structure_id: 1000000000011 };
    const url = 'https://esi.evetech.net/latest/corporations/98000002/structures/';

    // Seed unexpired cached page 1 claiming X-Pages: 2
    await setCachedEsiData(
      url,
      [struct1],
      '"etag-p1"',
      new Date(date.getTime() + 300_000).toUTCString(),
      date.getTime(),
      2
    );

    let page1NetworkHits = 0;
    server.use(
      http.get(url, ({ request }) => {
        const page = new URL(request.url).searchParams.get('page');
        if (page === '2') {
          return new HttpResponse(JSON.stringify({ error: 'Requested page does not exist' }), { status: 404 });
        }
        page1NetworkHits++;
        return HttpResponse.json([struct1], {
          headers: {
            'X-Pages': '1',
            Expires: new Date(date.getTime() + 300_000).toUTCString(),
          },
        });
      })
    );

    const liveUniverse = new LiveUniverseEsiService(new EsiFetcher());
    const res = await liveUniverse.getCorporationStructures(98000002, '2112345678', 'dummy-token');
    expect(page1NetworkHits).toBe(1);
    expect(res?.data).toHaveLength(1);
    expect((await getCachedEsiData(url, date.getTime()))?.totalPages).toBe(1);
  });

  it('fetches bounded multi-page X-Pages results in LiveUniverseEsiService.getCorporationStructures', async () => {
    const date = new Date(Date.UTC(MOCK_YEAR, 1, 1, NON_DOWNTIME_HOUR, 0, 0));
    vi.setSystemTime(date);

    const baseStructure = EsiCorporationStructureSchema.parse(mockCorporationStructures[0]);
    const struct1 = { ...baseStructure, structure_id: 1000000000001 };
    const struct2 = { ...baseStructure, structure_id: 1000000000002, state: 'armor_reinforce' as const };

    server.use(
      http.get('https://esi.evetech.net/latest/corporations/98000001/structures/', ({ request }) => {
        const page = new URL(request.url).searchParams.get('page');
        if (page === '2') {
          return HttpResponse.json([struct2], { headers: { 'X-Pages': '2' } });
        }
        return HttpResponse.json([struct1], { headers: { 'X-Pages': '2' } });
      })
    );

    const universeService = new LiveUniverseEsiService(new EsiFetcher());
    const result = await universeService.getCorporationStructures(98000001, '2112345678', 'dummy-token');
    expect(result?.data).toHaveLength(2);
    expect(result?.data?.map((s) => s.structure_id)).toEqual([1000000000001, 1000000000002]);
  });
});
