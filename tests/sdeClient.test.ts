import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fetchSdeSystem } from '../src/services/esi/sdeClient';
import { resetGlobalPauseForTests, resetQueueForTests } from '../src/services/esi/esiClient';
import * as esiRateLimit from '../src/services/esi/esiRateLimit';
import { clear, get, set, del } from 'idb-keyval';
import { HttpResponse, http } from 'msw';
import { server } from './setup';
import 'fake-indexeddb/auto';

describe('sdeClient', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    resetGlobalPauseForTests();
    resetQueueForTests();
    await clear();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-01-01T12:00:00Z'));
  });

  afterEach(async () => {
    vi.useRealTimers();
    await clear();
    resetGlobalPauseForTests();
    resetQueueForTests();
  });

  it('should return cached system name from IndexedDB without hitting ESI', async () => {
    await set('sde_system_30000142', 'Jita');

    const networkHit = vi.fn();
    server.use(
      http.get('https://esi.evetech.net/latest/universe/systems/:systemId/', () => {
        networkHit();
        return HttpResponse.error();
      })
    );

    const result = await fetchSdeSystem(30000142);

    expect(result).toBe('Jita');
    expect(networkHit).not.toHaveBeenCalled();
  });

  it('should fetch system via esiClient and cache both ESI response and sde_system_* key in IndexedDB', async () => {
    await del('sde_system_30002187');

    server.use(
      http.get('https://esi.evetech.net/latest/universe/systems/:systemId/', ({ params }) => {
        return HttpResponse.json({
          constellation_id: 20000322,
          name: 'Amarr',
          position: { x: 0, y: 0, z: 0 },
          security_status: 1.0,
          system_id: Number(params['systemId']),
        });
      })
    );

    const result = await fetchSdeSystem(30002187);

    expect(result).toBe('Amarr');
    expect(await get('sde_system_30002187')).toBe('Amarr');
    expect(await get('https://esi.evetech.net/latest/universe/systems/30002187/')).toBeDefined();
  });

  it('retries 500 responses through esiClient and throws after exhausting retries', async () => {
    const sleepSpy = vi.spyOn(esiRateLimit, 'sleep').mockResolvedValue();
    await del('sde_system_30002510');

    let attempts = 0;
    server.use(
      http.get('https://esi.evetech.net/latest/universe/systems/:systemId/', () => {
        attempts++;
        return new HttpResponse(null, { status: 500, statusText: 'Internal Server Error' });
      })
    );

    await expect(fetchSdeSystem(30002510)).rejects.toThrow(
      'Network error fetching SDE system 30002510: Error: ESI request failed with status 500 after retries.'
    );
    expect(attempts).toBe(4);
    expect(sleepSpy).toHaveBeenCalledTimes(3);
  });

  it('fails fast during daily downtime without hitting the network', async () => {
    vi.setSystemTime(new Date('2026-01-01T11:05:00Z'));

    const networkHit = vi.fn();
    server.use(
      http.get('https://esi.evetech.net/latest/universe/systems/:systemId/', () => {
        networkHit();
        return HttpResponse.json({
          constellation_id: 20000322,
          name: 'Amarr',
          position: { x: 0, y: 0, z: 0 },
          security_status: 1.0,
          system_id: 30002187,
        });
      })
    );

    await expect(fetchSdeSystem(30002187)).rejects.toThrow('Failed to fetch SDE system 30002187: HTTP 503');
    expect(networkHit).not.toHaveBeenCalled();
  });

  it('evicts corrupt non-string sde_system_* cache keys and re-fetches from ESI', async () => {
    await set('sde_system_30002187', { corrupted: true });

    server.use(
      http.get('https://esi.evetech.net/latest/universe/systems/:systemId/', ({ params }) => {
        return HttpResponse.json({
          constellation_id: 20000322,
          name: 'Amarr',
          position: { x: 0, y: 0, z: 0 },
          security_status: 1.0,
          system_id: Number(params['systemId']),
        });
      })
    );

    const name = await fetchSdeSystem(30002187);
    expect(name).toBe('Amarr');
    expect(await get('sde_system_30002187')).toBe('Amarr');
  });

  it('does not cache malformed 200 OK SDE responses under the URL key and recovers on the next valid response', async () => {
    const url = 'https://esi.evetech.net/latest/universe/systems/30009999/';
    server.use(
      http.get(url, () =>
        HttpResponse.json(
          { bad: 'payload' },
          { headers: { Expires: new Date('2026-01-02T12:00:00Z').toUTCString() } }
        )
      )
    );

    await expect(fetchSdeSystem(30009999)).rejects.toThrow();
    expect(await get(url)).toBeUndefined();

    server.use(
      http.get(url, () =>
        HttpResponse.json({
          constellation_id: 20000322,
          name: 'Dodixie',
          position: { x: 0, y: 0, z: 0 },
          security_status: 0.9,
          system_id: 30009999,
        })
      )
    );

    expect(await fetchSdeSystem(30009999)).toBe('Dodixie');
  });
});
