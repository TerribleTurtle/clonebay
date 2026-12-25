import type { IEsiService } from '../../src/services/esi/IEsiService';
import { MockEsiService } from '../../src/services/esi/MockEsiService';
import { NameCacheService } from '../../src/services/NameCacheService';
import { clear, keys } from 'idb-keyval';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { processMetrics, type EsiMetricsContext } from '../../src/workers/processors/metricsProcessor';
import { ESI_SCOPE } from '../../src/config/scopePacks';
import { EsiShipSchema } from '../../src/schemas/esi';
import characterShipRaw from '../fixtures/character_ship.json';

import { fetchSdeSystem } from '../../src/services/esi/sdeClient';

vi.mock('../../src/services/esi/sdeClient', () => ({
  fetchSdeSystem: vi.fn()
}));

describe('metricsProcessor', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let mockPostMessage: any;

  beforeEach(() => {
    mockPostMessage = vi.fn();
    vi.useFakeTimers();
    vi.mocked(fetchSdeSystem).mockResolvedValue('Jita');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllTimers();
  });

  it('should post ESI_METRICS_UPDATE with computed statuses', async () => {
    const now = new Date('2026-06-03T10:00:00Z').getTime();
    vi.setSystemTime(now);

    const context: EsiMetricsContext = {
      charId: 'char-1',
      charName: 'Test Char',
      charSkillsResult: undefined,
      walletResult: { status: 'Green', cached: false, data: 500000000 },
      locationResult: { status: 'Green', cached: false, data: { solar_system_id: 30000142, station_id: 60003760 } },
      shipResult: undefined,
      skillsResult: undefined,
      clonesResult: undefined,
      fatigueResult: undefined,
      transactionsResult: undefined,
      mailLabelsResult: undefined,
      contractsResult: undefined,
      marketOrdersResult: undefined,
      isMockMode: false,
      postMessage: mockPostMessage,
      esiService: { character: { getMail: vi.fn(), getCharacterSkills: vi.fn() }, universe: { resolveNames: vi.fn() } } as unknown as IEsiService,
      accessToken: 'token'
    };

    const promise = processMetrics(context);
    await vi.runAllTimersAsync();
    await promise;

    expect(mockPostMessage).toHaveBeenCalledWith(expect.objectContaining({
      type: 'ESI_METRICS_UPDATE',
      payload: expect.objectContaining({
        characterId: 'char-1',
        walletStatus: expect.any(String),
        locationStatus: expect.any(String),
        mailStatus: expect.any(String),
        cloneStatus: expect.any(String)
      })
    }));
  });

  it('should handle upstream service rejected promise gracefully', async () => {
    const context: EsiMetricsContext = {
      charId: 'char-1',
      charName: 'Test Char',
      charSkillsResult: undefined,
      walletResult: { status: 'Green', cached: false, data: 500000000 },
      locationResult: undefined,
      shipResult: undefined,
      skillsResult: undefined,
      clonesResult: undefined,
      fatigueResult: undefined,
      transactionsResult: undefined,
      mailLabelsResult: undefined,
      contractsResult: undefined,
      marketOrdersResult: undefined,
      isMockMode: false,
      postMessage: mockPostMessage,
      esiService: {
        character: {
          getMail: vi.fn().mockRejectedValue(new Error('Upstream error')),
          getAttributes: vi.fn().mockResolvedValue({ data: {} }),
          getCharacterSkills: vi.fn()
        },
        universe: {
          resolveNames: vi.fn()
        }
      } as unknown as IEsiService,
      accessToken: 'token'
    };

    await expect(processMetrics(context)).rejects.toThrow('Upstream error');
    expect(mockPostMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'ESI_METRICS_UPDATE',
        payload: expect.objectContaining({
          characterId: 'char-1',
          isk: undefined,
          walletStatus: 'Red',
        }),
      })
    );
    const errPayload = mockPostMessage.mock.calls[0]?.[0]?.payload;
    expect('isk' in errPayload).toBe(true);
  });

  it('should resolve shipTypeName when ship.ship_type_id is defined', async () => {
    const baseShip = EsiShipSchema.parse(characterShipRaw);
    const mockResolveNames = vi.fn().mockResolvedValue({
      status: 'Green',
      cached: false,
      data: [{ id: baseShip.ship_type_id, name: 'Megathron', category: 'inventory_type' }]
    });

    const context: EsiMetricsContext = {
      charId: 'char-1',
      charName: 'Test Char',
      charSkillsResult: undefined,
      walletResult: undefined,
      locationResult: undefined,
      shipResult: { status: 'Green', cached: false, data: baseShip },
      skillsResult: undefined,
      clonesResult: undefined,
      fatigueResult: undefined,
      transactionsResult: undefined,
      mailLabelsResult: undefined,
      contractsResult: undefined,
      marketOrdersResult: undefined,
      isMockMode: false,
      postMessage: mockPostMessage,
      esiService: {
        character: { getMail: vi.fn(), getCharacterSkills: vi.fn() },
        universe: { resolveNames: mockResolveNames }
      } as unknown as IEsiService,
      accessToken: 'token'
    };

    const promise = processMetrics(context);
    await vi.runAllTimersAsync();
    await promise;

    expect(mockPostMessage).toHaveBeenCalledWith(expect.objectContaining({
      type: 'ESI_METRICS_UPDATE',
      payload: expect.objectContaining({
        characterId: 'char-1',
        ship: baseShip,
        shipTypeName: 'Megathron'
      })
    }));
  });

  it('normalizes Offline null endpoint payloads to undefined instead of poisoning character status with nulls', async () => {
    const offline = { status: 'Offline' as const, cached: false, data: null };
    const esiService = new MockEsiService();
    vi.spyOn(esiService.character, 'getMail').mockResolvedValue(offline);
    vi.spyOn(esiService.character, 'getAttributes').mockResolvedValue(offline);
    vi.spyOn(esiService.skills, 'getSkillQueue').mockResolvedValue(offline);
    const context: EsiMetricsContext = {
      charId: 'char-offline',
      charName: 'Downtime Pilot',
      charSkillsResult: offline,
      walletResult: offline,
      locationResult: offline,
      shipResult: offline,
      skillsResult: offline,
      clonesResult: offline,
      fatigueResult: offline,
      transactionsResult: offline,
      mailLabelsResult: offline,
      contractsResult: offline,
      marketOrdersResult: offline,
      isMockMode: false,
      postMessage: mockPostMessage,
      esiService,
      accessToken: 'token',
    };

    const promise = processMetrics(context);
    await vi.runAllTimersAsync();
    await promise;

    const posted = mockPostMessage.mock.calls[0]?.[0];
    expect(posted.type).toBe('ESI_METRICS_UPDATE');
    expect(posted.payload.isk).toBeUndefined();
    expect(posted.payload.location).toBeUndefined();
    expect(posted.payload.ship).toBeUndefined();
    expect(posted.payload.clones).toBeUndefined();
    expect(posted.payload.fatigue).toBeUndefined();
    expect(posted.payload.mail).toBeUndefined();
  });

  it('uses injected shared nameCache and performs zero IndexedDB writes in Mock Mode', async () => {
    vi.useRealTimers();
    await clear();
    const esiService = new MockEsiService();
    const sharedNameCache = new NameCacheService(esiService.universe, false);
    const resolveSpy = vi.spyOn(sharedNameCache, 'resolveIdsToNames');

    const baseShip = EsiShipSchema.parse(characterShipRaw);
    const context: EsiMetricsContext = {
      charId: 'mock-1',
      charName: 'Mock Pilot',
      charSkillsResult: undefined,
      walletResult: { status: 'Green', cached: false, data: 500000000 },
      locationResult: { status: 'Green', cached: false, data: { solar_system_id: 30000142, station_id: 60003760 } },
      shipResult: { status: 'Green', cached: false, data: baseShip },
      skillsResult: undefined,
      clonesResult: undefined,
      fatigueResult: undefined,
      transactionsResult: undefined,
      mailLabelsResult: undefined,
      contractsResult: undefined,
      marketOrdersResult: undefined,
      isMockMode: true,
      postMessage: mockPostMessage,
      esiService,
      accessToken: 'mock_token',
      nameCache: sharedNameCache,
    };

    await processMetrics(context);

    expect(resolveSpy).toHaveBeenCalled();
    expect(await keys()).toEqual([]);
  });

  it('skips buildMailContext and buildSpContext HTTP calls and marks ungranted metrics Offline', async () => {
    vi.useRealTimers();
    const getMailSpy = vi.fn();
    const getAttributesSpy = vi.fn();

    const context: EsiMetricsContext = {
      charId: 'char-scoped',
      charName: 'Scoped Pilot',
      charSkillsResult: undefined,
      walletResult: { status: 'Green', cached: false, data: 600_000_000 },
      locationResult: undefined,
      shipResult: undefined,
      skillsResult: undefined,
      clonesResult: undefined,
      fatigueResult: undefined,
      transactionsResult: undefined,
      mailLabelsResult: undefined,
      contractsResult: undefined,
      marketOrdersResult: undefined,
      isMockMode: false,
      postMessage: mockPostMessage,
      esiService: {
        character: { getMail: getMailSpy, getAttributes: getAttributesSpy },
        universe: { resolveNames: vi.fn() },
      } as unknown as IEsiService,
      accessToken: 'token',
      grantedScopes: new Set([ESI_SCOPE.READ_WALLET]),
    };

    await processMetrics(context);

    expect(getMailSpy).not.toHaveBeenCalled();
    expect(getAttributesSpy).not.toHaveBeenCalled();
    expect(mockPostMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'ESI_METRICS_UPDATE',
        payload: expect.objectContaining({
          characterId: 'char-scoped',
          walletStatus: 'Green',
          locationStatus: 'Offline',
          mailStatus: 'Offline',
          cloneStatus: 'Offline',
          mailContext: undefined,
          spContext: undefined,
          clonesContext: undefined,
        }),
      })
    );
  });
});
