/* eslint-disable max-lines */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { clear, get, keys, set } from 'idb-keyval';
import { fetchCharacterData } from '../../src/workers/characterFetcher';
import {
  CORE_CHORES_SCOPES,
  INTEL_COMMS_SCOPES,
} from '../../src/config/scopePacks';
import * as NotificationRepository from '../../src/repositories/NotificationRepository';
import * as sdeClient from '../../src/services/esi/sdeClient';
import { logger } from '../../src/utils/logger';
import { setCachedEsiData } from '../../src/services/esi/esiCache';
import { MockEsiService } from '../../src/services/esi/MockEsiService';
import { NameCacheService } from '../../src/services/NameCacheService';
import type { WorkerContext } from '../../src/workers/types';
import type { EsiResponse } from '../../src/services/esi/esiClient';
import type { Mock } from 'vitest';
import { OAuthExpiredError } from '../../src/errors/AuthErrors';
import { useBoundStore } from '../../src/store/useBoundStore';
import { DEFAULT_OFFLINE_STATUS } from '../../src/store/slices/types';
import { EsiCorporationStructureSchema, type EsiCorporationStructure } from '../../src/schemas/esi/corporation';
import { EsiShipSchema, EsiClonesSchema, EsiPlanetSchema, EsiPlanetLayoutSchema } from '../../src/schemas/esi';
import mockCorporationStructuresRaw from '../fixtures/mockCorporationStructures.json';
import characterShipRaw from '../fixtures/character_ship.json';
import characterClonesRaw from '../fixtures/character_clones.json';
import mockPlanetsRaw from '../fixtures/mockPlanets.json';
import characterPlanetRaw from '../fixtures/character_planet.json';
import mockNotificationsRaw from '../fixtures/mockNotifications.json';
import mockWalletJournalRaw from '../fixtures/mockWalletJournal.json';
import characterSkillsRaw from '../fixtures/character_skills.json';

function isRecord(val: unknown): val is Record<string, unknown> {
  return typeof val === 'object' && val !== null;
}

function extractPayload(msg: unknown): Record<string, unknown> {
  if (isRecord(msg) && msg['type'] === 'ESI_METRICS_UPDATE' && isRecord(msg['payload'])) {
    return Object.fromEntries(Object.entries(msg['payload']));
  }
  throw new Error('Expected ESI_METRICS_UPDATE message with object payload');
}

function stubCachedSecondaryEndpoints(service: MockEsiService) {
  vi.spyOn(service.character, 'getCharacterNotifications').mockResolvedValue({ data: [], status: 'Green', cached: true });
  vi.spyOn(service.wallet, 'getWalletJournal').mockResolvedValue({ data: [], status: 'Green', cached: true });
}

describe('characterFetcher', () => {
  let mockWorkerContext: WorkerContext;
  let mockPostMessage: Mock<(msg: unknown) => void>;
  let mockEsiService: MockEsiService;
  let nameCache: NameCacheService;
  let structuresCache: Map<number, Promise<EsiResponse<EsiCorporationStructure[]> | null>>;

  beforeEach(() => {
    vi.clearAllMocks();
    mockPostMessage = vi.fn();
    mockWorkerContext = {
      postMessage: mockPostMessage,
      setTimeout: vi.fn(() => 0),
      clearTimeout: vi.fn(),
    };
    mockEsiService = new MockEsiService();
    nameCache = new NameCacheService(mockEsiService.universe);
    structuresCache = new Map();
  });

  const runPoll = (
    isMockMode: boolean,
    accessToken = 'token',
    refreshToken = 'ref',
    confirmCharacterActive?: () => Promise<boolean>
  ) =>
    fetchCharacterData(
      'char-123',
      { accessToken, refreshToken, characterName: 'Bob' },
      isMockMode,
      mockWorkerContext,
      mockEsiService,
      nameCache,
      structuresCache,
      confirmCharacterActive
    );

  it('catches and isolates errors in skills processor without throwing top-level error in Promise.allSettled', async () => {
    vi.spyOn(mockEsiService.skills, 'getSkillQueue').mockRejectedValue(new Error('Skill Queue Fetch Failed'));
    vi.spyOn(mockEsiService.character, 'getCharacterNotifications').mockResolvedValue({ data: [], status: 'Green', cached: false });
    vi.spyOn(mockEsiService.wallet, 'getWalletJournal').mockResolvedValue({ data: [], status: 'Green', cached: false });

    await expect(runPoll(true)).resolves.toEqual({ authExpired: false });

    expect(mockPostMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'ESI_METRICS_UPDATE',
        payload: expect.objectContaining({ characterId: 'char-123', skills: 'Red' })
      })
    );
  });

  it('returns authExpired without posting premature ESI_METRICS_UPDATE or fake Red statuses on OAuthExpiredError', async () => {
    const expiredErr = new OAuthExpiredError('char-123', 'ESI OAuth Refresh failed with status 400', 400);
    vi.spyOn(mockEsiService.skills, 'getSkillQueue').mockRejectedValue(expiredErr);
    vi.spyOn(mockEsiService.character, 'getMail').mockRejectedValue(expiredErr);
    vi.spyOn(mockEsiService.character, 'getCharacterNotifications').mockRejectedValue(expiredErr);
    vi.spyOn(mockEsiService.wallet, 'getWalletJournal').mockRejectedValue(expiredErr);

    const result = await runPoll(false, 'expired-token', 'expired-ref');
    expect(result).toEqual({ authExpired: true });
    expect(mockPostMessage).not.toHaveBeenCalled();
  });

  it('clears authExpired on a successful poll', async () => {
    vi.spyOn(mockEsiService.character, 'getCharacterNotifications').mockResolvedValue({ data: [], status: 'Green', cached: false });
    vi.spyOn(mockEsiService.wallet, 'getWalletJournal').mockResolvedValue({ data: [], status: 'Green', cached: false });

    const result = await runPoll(true);
    expect(result).toEqual({ authExpired: false });

    expect(mockPostMessage).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'ESI_METRICS_UPDATE',
        payload: expect.objectContaining({ characterId: 'char-123', authExpired: false })
      })
    );
  });

  it('surfaces OAuthExpiredError from nested metricsFetcher, industryFetcher, and piProcessor while preserving cached telemetry', async () => {
    const expiredErr = new OAuthExpiredError('char-123', 'Refresh token invalid_grant', 400);

    vi.spyOn(mockEsiService.wallet, 'getWallet').mockRejectedValue(expiredErr);
    stubCachedSecondaryEndpoints(mockEsiService);
    vi.spyOn(mockEsiService.character, 'getCharacterRoles').mockRejectedValue(new Error('Roles HTTP 500'));

    const cachedShip = EsiShipSchema.parse(characterShipRaw);
    const cachedClones = EsiClonesSchema.parse(characterClonesRaw);
    const cachedStructure = EsiCorporationStructureSchema.parse(mockCorporationStructuresRaw[0]);

    useBoundStore.setState({
      characters: {
        'char-123': {
          ...DEFAULT_OFFLINE_STATUS,
          name: 'Bob',
          isk: 950_000_000,
          totalSp: 42_000_000,
          locationName: 'Jita',
          ship: cachedShip,
          clones: cachedClones,
          structures: [cachedStructure],
          skills: 'Green',
          structureStatus: 'Green',
        }
      },
      lastPolled: null,
    });

    const outcome = await runPoll(false, 'stale-token', 'expired-ref');
    expect(outcome).toEqual({ authExpired: true });
    expect(mockPostMessage).not.toHaveBeenCalled();

    useBoundStore.getState().updateMultipleCharacters({
      'char-123': { ...DEFAULT_OFFLINE_STATUS, authExpired: outcome.authExpired },
    });
    const stored = useBoundStore.getState().characters['char-123'];
    expect(stored).toMatchObject({
      authExpired: true,
      skills: 'Offline',
      structureStatus: 'Offline',
      isk: 950_000_000,
      totalSp: 42_000_000,
      locationName: 'Jita',
      ship: cachedShip,
      clones: cachedClones,
      structures: [cachedStructure],
    });
  });

  it('propagates OAuthExpiredError from industryFetcher even when other endpoints succeed', async () => {
    vi.spyOn(mockEsiService.industry, 'getIndustryJobs').mockRejectedValue(
      new OAuthExpiredError('char-123', 'Industry refresh failed', 400)
    );
    stubCachedSecondaryEndpoints(mockEsiService);

    await expect(runPoll(false)).resolves.toEqual({ authExpired: true });
  });

  it('propagates OAuthExpiredError from getPlanets and partial-cache getPlanetLayout without premature metrics post', async () => {
    stubCachedSecondaryEndpoints(mockEsiService);
    vi.spyOn(mockEsiService.industry, 'getPlanets').mockRejectedValueOnce(
      new OAuthExpiredError('char-123', 'Planets refresh failed', 400)
    );

    await expect(runPoll(false)).resolves.toEqual({ authExpired: true });
    expect(mockPostMessage).not.toHaveBeenCalled();

    const basePlanet = EsiPlanetSchema.parse(mockPlanetsRaw[0]);
    const twoPlanets = [
      { ...basePlanet, planet_id: 40000001 },
      { ...basePlanet, planet_id: 40000002 },
    ];
    const cachedLayout = EsiPlanetLayoutSchema.parse(characterPlanetRaw);

    vi.spyOn(mockEsiService.industry, 'getPlanets').mockResolvedValueOnce({
      data: twoPlanets,
      status: 'Green',
      cached: true,
    });
    vi.spyOn(mockEsiService.industry, 'getPlanetLayout')
      .mockResolvedValueOnce({ data: cachedLayout, status: 'Green', cached: true })
      .mockRejectedValueOnce(new OAuthExpiredError('char-123', 'Planet layout refresh failed', 400));

    await expect(runPoll(false)).resolves.toEqual({ authExpired: true });
    expect(mockPostMessage).not.toHaveBeenCalled();
  });

  it('isolates foreign-pilot OAuthExpiredError in getPlanets and partial-cache getPlanetLayout', async () => {
    stubCachedSecondaryEndpoints(mockEsiService);
    const basePlanet = EsiPlanetSchema.parse(mockPlanetsRaw[0]);
    const twoPlanets = [
      { ...basePlanet, planet_id: 40000001 },
      { ...basePlanet, planet_id: 40000002 },
    ];
    const cachedLayout = EsiPlanetLayoutSchema.parse(characterPlanetRaw);

    vi.spyOn(mockEsiService.industry, 'getPlanets').mockResolvedValueOnce({
      data: twoPlanets,
      status: 'Green',
      cached: true,
    });
    vi.spyOn(mockEsiService.industry, 'getPlanetLayout')
      .mockResolvedValueOnce({ data: cachedLayout, status: 'Green', cached: true })
      .mockRejectedValueOnce(new OAuthExpiredError('other-pilot-999', 'Foreign layout expired', 400));

    await expect(runPoll(false)).resolves.toEqual({ authExpired: false });
    const partialPayload = extractPayload(mockPostMessage.mock.calls[0]?.[0]);
    expect(partialPayload['authExpired']).toBe(false);
    expect(partialPayload['pi']).not.toBe('Offline');

    mockPostMessage.mockClear();
    vi.spyOn(mockEsiService.industry, 'getPlanets').mockRejectedValueOnce(
      new OAuthExpiredError('other-pilot-999', 'Foreign planets expired', 400)
    );

    await expect(runPoll(false)).resolves.toEqual({ authExpired: false });
    const planetsErrPayload = extractPayload(mockPostMessage.mock.calls[0]?.[0]);
    expect(planetsErrPayload['authExpired']).toBe(false);
    expect(planetsErrPayload['pi']).toBe('Red');
  });

  it('ignores foreign character OAuthExpiredError and maps structure errors to structureStatus instead of structures', async () => {
    vi.spyOn(mockEsiService.character, 'getCharacterRoles').mockRejectedValue(
      new OAuthExpiredError('other-pilot-999', 'Other pilot expired', 400)
    );
    stubCachedSecondaryEndpoints(mockEsiService);

    await expect(runPoll(true)).resolves.toEqual({ authExpired: false });
    const payload = extractPayload(mockPostMessage.mock.calls[0]?.[0]);
    expect(payload['authExpired']).toBe(false);
    expect(payload['structureStatus']).toBe('Red');
    expect('structures' in payload).toBe(false);
  });

  const seedCachedCharacterIdb = async (charId: string) => {
    await set(`eve_notifications_${charId}`, [{ ...mockNotificationsRaw[0]!, notification_id: 99 }]);
    await set(`eve_wallet_journal_${charId}`, [{ ...mockWalletJournalRaw[0]!, id: 88 }]);
    await setCachedEsiData(
      `https://esi.evetech.net/latest/characters/${charId}/skills/`,
      { ...characterSkillsRaw, total_sp: 5_000_000 },
      'etag',
      null,
      Date.now()
    );
  };

  it('suppresses 200 OK ESI_METRICS_UPDATE and purges raced IDB caches when confirmCharacterActive resolves false', async () => {
    await clear();
    await seedCachedCharacterIdb('char-123');

    const outcome = await runPoll(false, 'valid-20m-token', 'ref', async () => false);

    expect(outcome).toEqual({ authExpired: false });
    expect(mockPostMessage).not.toHaveBeenCalled();
    expect(await get('eve_notifications_char-123')).toBeUndefined();
    expect(await get('eve_wallet_journal_char-123')).toBeUndefined();
    expect(await get('https://esi.evetech.net/latest/characters/char-123/skills/')).toBeUndefined();
  });

  it('purges raced IDB caches when confirmCharacterActive resolves false even if an endpoint threw OAuthExpiredError', async () => {
    await clear();
    await seedCachedCharacterIdb('char-123');
    vi.spyOn(mockEsiService.wallet, 'getWallet').mockRejectedValue(
      new OAuthExpiredError('char-123', 'Expired during delete', 400)
    );

    const outcome = await runPoll(false, 'stale-token', 'ref', async () => false);

    expect(outcome).toEqual({ authExpired: false });
    expect(mockPostMessage).not.toHaveBeenCalled();
    expect(await get('eve_notifications_char-123')).toBeUndefined();
    expect(await get('eve_wallet_journal_char-123')).toBeUndefined();
    expect(await get('https://esi.evetech.net/latest/characters/char-123/skills/')).toBeUndefined();
  });

  it('logs cleanup errors loudly if raced IDB purge fails when confirmCharacterActive resolves false', async () => {
    await clear();
    await seedCachedCharacterIdb('char-123');
    const storageErr = new Error('IDB delete blocked');
    const deleteSpy = vi
      .spyOn(NotificationRepository, 'deleteCharacterNotifications')
      .mockRejectedValueOnce(storageErr);
    const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});

    try {
      const outcome = await runPoll(false, 'valid-20m-token', 'ref', async () => false);

      expect(outcome).toEqual({ authExpired: false });
      expect(mockPostMessage).not.toHaveBeenCalled();
      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('Failed to purge raced IDB caches for char-123'),
        storageErr
      );
      expect(await get('eve_wallet_journal_char-123')).toBeUndefined();
      expect(await get('https://esi.evetech.net/latest/characters/char-123/skills/')).toBeUndefined();
    } finally {
      deleteSpy.mockRestore();
      errorSpy.mockRestore();
    }
  });

  it('bypasses live IndexedDB writes and live fetchSdeSystem network calls when polling in Mock Mode', async () => {
    await clear();
    const sdeSpy = vi.spyOn(sdeClient, 'fetchSdeSystem');

    try {
      const outcome = await fetchCharacterData(
        '90000001',
        undefined,
        true,
        mockWorkerContext,
        mockEsiService,
        nameCache,
        structuresCache
      );

      expect(outcome).toEqual({ authExpired: false });
      expect(sdeSpy).not.toHaveBeenCalled();
      expect(await keys()).toEqual([]);

      const emitted = extractPayload(mockPostMessage.mock.calls[0]?.[0]);
      expect(emitted['characterId']).toBe('90000001');
      expect(emitted['locationName']).toBe('Jita');
      expect(emitted['warStatus']).toBeDefined();
    } finally {
      sdeSpy.mockRestore();
    }
  });

  it('extracts removedCorpIds from raced batchedPayload structures and cleans eve_name_cache on raced delete', async () => {
    await clear();
    const baseStruct = EsiCorporationStructureSchema.parse(mockCorporationStructuresRaw[0]);
    const racedCorpId = 98000555;
    const otherCorpId = 98000999;

    await set('eve_auth_tokens', {
      '2119999999': {
        accessToken: 'other-tok',
        refreshToken: 'other-ref',
        characterName: 'Remaining Pilot',
      },
    });
    await set('eve_name_cache', {
      2110000123: 'Raced Pilot',
      2119999999: 'Remaining Pilot',
    });
    await setCachedEsiData(
      `https://esi.evetech.net/latest/corporations/${racedCorpId}/structures/`,
      [{ ...baseStruct, corporation_id: racedCorpId }],
      'e-raced-corp',
      null,
      Date.now()
    );
    await setCachedEsiData(
      `https://esi.evetech.net/latest/corporations/${otherCorpId}/structures/`,
      [{ ...baseStruct, corporation_id: otherCorpId }],
      'e-other-corp',
      null,
      Date.now()
    );

    vi.spyOn(mockEsiService.character, 'getCharacterRoles').mockResolvedValue({
      data: { roles_at_hq: ['Station_Manager'] },
      status: 'Green',
      cached: false,
    });
    vi.spyOn(mockEsiService.character, 'getPublicCharacterInfo').mockResolvedValue({
      data: { corporation_id: racedCorpId, name: 'Raced Pilot', birthday: '2020-01-01T00:00:00Z', gender: 'male', race_id: 1, bloodline_id: 1 },
      status: 'Green',
      cached: false,
    });
    vi.spyOn(mockEsiService.universe, 'getCorporationStructures').mockResolvedValue({
      data: [{ ...baseStruct, corporation_id: racedCorpId }],
      status: 'Green',
      cached: false,
    });

    const outcome = await fetchCharacterData(
      '2110000123',
      { accessToken: 'tok', refreshToken: 'ref', characterName: 'Raced Pilot' },
      false,
      mockWorkerContext,
      mockEsiService,
      nameCache,
      structuresCache,
      async () => false
    );

    expect(outcome).toEqual({ authExpired: false });
    expect(mockPostMessage).not.toHaveBeenCalled();
    expect(
      await get(`https://esi.evetech.net/latest/corporations/${racedCorpId}/structures/`)
    ).toBeUndefined();
    expect(
      await get(`https://esi.evetech.net/latest/corporations/${otherCorpId}/structures/`)
    ).toBeDefined();
    expect(await get('eve_name_cache')).toEqual({
      2119999999: 'Remaining Pilot',
    });
  });

  it('gates ungranted ESI calls on Core Chores scopes and marks locked modules Offline without HTTP calls', async () => {
    const locationSpy = vi.spyOn(mockEsiService.character, 'getLocation');
    const shipSpy = vi.spyOn(mockEsiService.character, 'getShip');
    const mailLabelsSpy = vi.spyOn(mockEsiService.character, 'getMailLabels');
    const mailSpy = vi.spyOn(mockEsiService.character, 'getMail');
    const contractsSpy = vi.spyOn(mockEsiService.character, 'getContracts');
    const ordersSpy = vi.spyOn(mockEsiService.wallet, 'getMarketOrders');
    const rolesSpy = vi.spyOn(mockEsiService.character, 'getCharacterRoles');
    const structuresSpy = vi.spyOn(mockEsiService.universe, 'getCorporationStructures');
    const notificationsSpy = vi.spyOn(mockEsiService.character, 'getCharacterNotifications');

    const walletSpy = vi.spyOn(mockEsiService.wallet, 'getWallet');
    const skillQueueSpy = vi.spyOn(mockEsiService.skills, 'getSkillQueue');
    const planetsSpy = vi.spyOn(mockEsiService.industry, 'getPlanets');

    const outcome = await fetchCharacterData(
      'char-core',
      {
        accessToken: 'tok-core',
        refreshToken: 'ref-core',
        characterName: 'Core Pilot',
        scopes: [...CORE_CHORES_SCOPES],
      },
      false,
      mockWorkerContext,
      mockEsiService,
      nameCache,
      structuresCache
    );

    expect(outcome).toEqual({ authExpired: false });
    expect(walletSpy).toHaveBeenCalledTimes(1);
    expect(skillQueueSpy).toHaveBeenCalledTimes(1);
    expect(planetsSpy).toHaveBeenCalledTimes(1);

    expect(locationSpy).not.toHaveBeenCalled();
    expect(shipSpy).not.toHaveBeenCalled();
    expect(mailLabelsSpy).not.toHaveBeenCalled();
    expect(mailSpy).not.toHaveBeenCalled();
    expect(contractsSpy).not.toHaveBeenCalled();
    expect(ordersSpy).not.toHaveBeenCalled();
    expect(rolesSpy).not.toHaveBeenCalled();
    expect(structuresSpy).not.toHaveBeenCalled();
    expect(notificationsSpy).not.toHaveBeenCalled();

    const payload = extractPayload(mockPostMessage.mock.calls[0]?.[0]);
    expect(payload['grantedScopes']).toEqual([...CORE_CHORES_SCOPES]);
    expect(payload['locationStatus']).toBe('Offline');
    expect(payload['mailStatus']).toBe('Offline');
    expect(payload['structureStatus']).toBe('Offline');
    expect(payload['warStatus']).toBe('Offline');
  });

  it('uses non-expiring JWT scp fallback for v1 IndexedDB records without stored scopes array', async () => {
    const expiredCoreJwt = `${btoa(JSON.stringify({ alg: 'RS256' }))}.${btoa(
      JSON.stringify({
        sub: 'CHARACTER:EVE:char-v1',
        exp: 1000,
        scp: [...CORE_CHORES_SCOPES, ...INTEL_COMMS_SCOPES],
      })
    )}.${btoa('sig')}`;

    const locationSpy = vi.spyOn(mockEsiService.character, 'getLocation');
    const mailSpy = vi.spyOn(mockEsiService.character, 'getMail');
    const rolesSpy = vi.spyOn(mockEsiService.character, 'getCharacterRoles');
    const notificationsSpy = vi.spyOn(mockEsiService.character, 'getCharacterNotifications');

    const outcome = await fetchCharacterData(
      'char-v1',
      {
        accessToken: expiredCoreJwt,
        refreshToken: 'ref-v1',
        characterName: 'Legacy Pilot',
      },
      false,
      mockWorkerContext,
      mockEsiService,
      nameCache,
      structuresCache
    );

    expect(outcome).toEqual({ authExpired: false });
    expect(locationSpy).toHaveBeenCalledTimes(1);
    expect(mailSpy).toHaveBeenCalledTimes(1);
    expect(rolesSpy).not.toHaveBeenCalled();
    expect(notificationsSpy).not.toHaveBeenCalled();

    const payload = extractPayload(mockPostMessage.mock.calls[0]?.[0]);
    expect(payload['grantedScopes']).toEqual([...CORE_CHORES_SCOPES, ...INTEL_COMMS_SCOPES]);
    expect(payload['structureStatus']).toBe('Offline');
    expect(payload['warStatus']).toBe('Offline');
  });

  it('skips all authenticated ESI calls and emits Offline when granted scopes are empty', async () => {
    const walletSpy = vi.spyOn(mockEsiService.wallet, 'getWallet');
    const journalSpy = vi.spyOn(mockEsiService.wallet, 'getWalletJournal');
    const skillsSpy = vi.spyOn(mockEsiService.skills, 'getSkillQueue');
    const indySpy = vi.spyOn(mockEsiService.industry, 'getIndustryJobs');
    const planetsSpy = vi.spyOn(mockEsiService.industry, 'getPlanets');
    const attrsSpy = vi.spyOn(mockEsiService.character, 'getAttributes');

    const outcome = await fetchCharacterData(
      'char-empty',
      {
        accessToken: 'tok-empty',
        refreshToken: 'ref-empty',
        characterName: 'Zero Scope Pilot',
        scopes: [],
      },
      false,
      mockWorkerContext,
      mockEsiService,
      nameCache,
      structuresCache
    );

    expect(outcome).toEqual({ authExpired: false });
    expect(walletSpy).not.toHaveBeenCalled();
    expect(journalSpy).not.toHaveBeenCalled();
    expect(skillsSpy).not.toHaveBeenCalled();
    expect(indySpy).not.toHaveBeenCalled();
    expect(planetsSpy).not.toHaveBeenCalled();
    expect(attrsSpy).not.toHaveBeenCalled();

    const payload = extractPayload(mockPostMessage.mock.calls[0]?.[0]);
    expect(payload['grantedScopes']).toEqual([]);
    expect(payload['skills']).toBe('Offline');
    expect(payload['industry']).toBe('Offline');
    expect(payload['pi']).toBe('Offline');
    expect(payload['walletStatus']).toBe('Offline');
    expect(payload['locationStatus']).toBe('Offline');
    expect(payload['mailStatus']).toBe('Offline');
    expect(payload['cloneStatus']).toBe('Offline');
    expect(payload['structureStatus']).toBe('Offline');
    expect(payload['warStatus']).toBe('Offline');
    expect('activeSkillFinishAt' in payload).toBe(false);
    expect('queueFinishAt' in payload).toBe(false);
    expect('piTimers' in payload).toBe(false);
    expect('indyTimers' in payload).toBe(false);
  });

  it('propagates Red warStatus when notifications fetch fails and Offline when notifications return Offline', async () => {
    vi.spyOn(mockEsiService.character, 'getCharacterNotifications').mockRejectedValueOnce(new Error('HTTP 502'));
    await expect(runPoll(false)).resolves.toEqual({ authExpired: false });
    const errPayload = extractPayload(mockPostMessage.mock.calls[0]?.[0]);
    expect(errPayload['warStatus']).toBe('Red');

    mockPostMessage.mockClear();
    vi.spyOn(mockEsiService.character, 'getCharacterNotifications').mockResolvedValueOnce({
      status: 'Offline',
      cached: false,
      data: null,
    });
    await expect(runPoll(false)).resolves.toEqual({ authExpired: false });
    const offlinePayload = extractPayload(mockPostMessage.mock.calls[0]?.[0]);
    expect(offlinePayload['warStatus']).toBe('Offline');
  });
});
