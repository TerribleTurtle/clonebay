import { describe, it, expect, vi, beforeEach } from 'vitest';
import { fetchSdeSystem } from '../src/services/esi/sdeClient';
import { get, set, del } from 'idb-keyval';
import { HttpResponse, http } from 'msw';
import { server } from './setup';
import 'fake-indexeddb/auto';

describe('sdeClient', () => {
  beforeEach(() => {
    vi.clearAllMocks();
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

  it('should fetch system from ESI and cache its name in IndexedDB if not cached', async () => {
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
    const cached = await get('sde_system_30002187');
    expect(cached).toBe('Amarr');
  });

  it('should throw an error if ESI returns non-200 HTTP status', async () => {
    await del('sde_system_30002510');

    server.use(
      http.get('https://esi.evetech.net/latest/universe/systems/:systemId/', () => {
        return new HttpResponse(null, { status: 500, statusText: 'Internal Server Error' });
      })
    );

    await expect(fetchSdeSystem(30002510)).rejects.toThrow('Failed to fetch SDE system 30002510: HTTP 500');
  });
});
