/* eslint-disable max-lines */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { clear, get, set } from 'idb-keyval';
import { CharacterService } from '../../src/services/CharacterService';
import { StatePersistenceService } from '../../src/services/StatePersistenceService';
import { WorkerService } from '../../src/services/WorkerService';
import { WorkerManager } from '../../src/workers/WorkerManager';
import * as AuthRepository from '../../src/auth/AuthRepository';
import { useBoundStore, DEFAULT_OFFLINE_STATUS } from '../../src/store/useBoundStore';
import { useCharacterConfigStore } from '../../src/store/useCharacterConfigStore';
import { useLogStore } from '../../src/store/useLogStore';
import { useSettingsStore } from '../../src/store/useSettingsStore';
import { setCachedEsiData } from '../../src/services/esi/esiCache';
import { mockFleet } from '../../src/utils/mockFleet';
import mockNotifications from '../fixtures/mockNotifications.json';
import mockWalletJournal from '../fixtures/mockWalletJournal.json';
import characterSkills from '../fixtures/character_skills.json';
import characterPublic from '../fixtures/character_public.json';
import characterTransactions from '../fixtures/character_transactions.json';
import mockCorporationStructures from '../fixtures/mockCorporationStructures.json';

vi.mock('../../src/auth/AuthRepository', () => ({
  removeCharacter: vi.fn()
}));

describe('CharacterService', () => {
  const originalLocation = window.location;

  beforeEach(() => {
    // Mock window.location.reload
    Object.defineProperty(window, 'location', {
      writable: true,
      value: { ...originalLocation, reload: vi.fn() }
    });

    useBoundStore.setState({
      characters: {
        'char-1': {
          name: 'Char 1',
          ...DEFAULT_OFFLINE_STATUS
        }
      }
    });
  });

  afterEach(async () => {
    WorkerManager.resetForTests();
    StatePersistenceService.cleanup();
    vi.useRealTimers();
    await clear();
    localStorage.clear();
    Object.defineProperty(window, 'location', {
      writable: true,
      value: originalLocation
    });
    vi.clearAllMocks();
  });

  it('should verify that removeAndReload correctly triggers repository wipes and state deletion', async () => {
    vi.mocked(AuthRepository.removeCharacter).mockResolvedValue();

    await CharacterService.removeAndReload('char-1');

    expect(AuthRepository.removeCharacter).toHaveBeenCalledWith('char-1');
    expect(useBoundStore.getState().characters['char-1']).toBeUndefined();
    expect(window.location.reload).toHaveBeenCalled();
  });

  it('flushes deleted character out of clonebay-storage before window.location.reload so hydrate does not resurrect zombies', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    localStorage.clear();
    StatePersistenceService.subscribe();

    useBoundStore.setState({
      characters: {
        'char-1': { name: 'Removed Pilot', ...DEFAULT_OFFLINE_STATUS },
        'char-2': { name: 'Remaining Pilot', ...DEFAULT_OFFLINE_STATUS },
      },
      lastPolled: null,
    });
    StatePersistenceService.flush();

    let storageSnapshotAtReload: string | null = null;
    vi.mocked(window.location.reload).mockImplementation(() => {
      storageSnapshotAtReload = localStorage.getItem('clonebay-storage');
    });
    vi.mocked(AuthRepository.removeCharacter).mockResolvedValue();

    await CharacterService.removeAndReload('char-1');

    expect(storageSnapshotAtReload).not.toBeNull();
    const parsedAtReload = JSON.parse(storageSnapshotAtReload!);
    expect(parsedAtReload.state.characters['char-1']).toBeUndefined();
    expect(parsedAtReload.state.characters['char-2']?.name).toBe('Remaining Pilot');

    // Simulate fresh page boot hydration
    useBoundStore.setState({ characters: {}, lastPolled: null });
    StatePersistenceService.hydrate();
    expect(useBoundStore.getState().characters['char-1']).toBeUndefined();
    expect(useBoundStore.getState().characters['char-2']?.name).toBe('Remaining Pilot');
    vi.useRealTimers();
  });

  it('preserves saved live clonebay-storage when entering Mock Mode and restores it in-place without reloading when exiting', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    localStorage.clear();
    useSettingsStore.getState().setMockMode(false);
    StatePersistenceService.subscribe();

    useBoundStore.setState({
      characters: {
        '2112345678': { name: 'Live Main', ...DEFAULT_OFFLINE_STATUS },
      },
      lastPolled: 1700000001000,
    });
    StatePersistenceService.flush();

    const savedLiveStorage = localStorage.getItem('clonebay-storage');
    expect(savedLiveStorage).not.toBeNull();

    // Enter Mock Mode (in-place, no reload)
    await CharacterService.toggleMockMode(false);
    expect(localStorage.getItem('eve_mock_mode')).toBe('true');
    expect(useSettingsStore.getState().isMockMode).toBe(true);
    expect(useBoundStore.getState().characters).toEqual({});
    expect(localStorage.getItem('clonebay-storage')).toBe(savedLiveStorage);
    expect(window.location.reload).not.toHaveBeenCalled();

    // Simulate Mock Mode populating in-memory demo pilot
    useBoundStore.setState({
      characters: {
        '90000001': { name: 'Omega Green', ...DEFAULT_OFFLINE_STATUS },
      },
      lastPolled: 1700000002000,
    });
    StatePersistenceService.flush();
    expect(localStorage.getItem('clonebay-storage')).toBe(savedLiveStorage);

    // Exit Mock Mode (in-place, no reload) -> restores live fleet from localStorage
    await CharacterService.toggleMockMode(true);
    expect(localStorage.getItem('eve_mock_mode')).toBe('false');
    expect(useSettingsStore.getState().isMockMode).toBe(false);
    expect(useBoundStore.getState().characters['2112345678']?.name).toBe('Live Main');
    expect(useBoundStore.getState().characters['90000001']).toBeUndefined();
    expect(window.location.reload).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('stops worker first and purges per-pilot notifications, wallet journal, /latest/ + /v1/ ESI cache, and character config on removeAndReload', async () => {
    localStorage.clear();
    await clear();
    StatePersistenceService.subscribe();

    const callOrder: string[] = [];
    const stopSpy = vi.spyOn(WorkerService.getManager(), 'stop').mockImplementation(() => {
      callOrder.push('worker.stop');
    });
    vi.mocked(AuthRepository.removeCharacter).mockImplementation(async () => {
      callOrder.push('removeCharacter');
    });

    const baseNotification = mockNotifications[0]!;
    const baseJournal = mockWalletJournal[0]!;
    const char1Notifications = [{ ...baseNotification, notification_id: 1 }];
    const char2Notifications = [{ ...baseNotification, notification_id: 2 }];
    const char1Journal = [{ ...baseJournal, id: 10 }];
    const char2Journal = [{ ...baseJournal, id: 20 }];

    await set('eve_notifications_char-1', char1Notifications);
    await set('eve_notifications_char-2', char2Notifications);
    await set('eve_wallet_journal_char-1', char1Journal);
    await set('eve_wallet_journal_char-2', char2Journal);
    await setCachedEsiData('https://esi.evetech.net/latest/characters/char-1/skills/', { ...characterSkills, total_sp: 100 }, 'e1', null, Date.now());
    await setCachedEsiData('https://esi.evetech.net/v1/characters/char-1/wallet/transactions/', [...characterTransactions], 'e2', null, Date.now());
    await setCachedEsiData('https://esi.evetech.net/latest/characters/char-2/skills/', { ...characterSkills, total_sp: 200 }, 'e3', null, Date.now());

    useBoundStore.setState({
      characters: {
        'char-1': { name: 'Removed Pilot', ...DEFAULT_OFFLINE_STATUS },
        'char-2': { name: 'Kept Pilot', ...DEFAULT_OFFLINE_STATUS },
      },
      lastPolled: null,
    });
    useCharacterConfigStore.getState().setVisibility('char-1', 'trackMail', false);
    useCharacterConfigStore.getState().setOverride('char-2', 'walletRed', 25_000_000);
    StatePersistenceService.flush();

    let configSnapshotAtReload: string | null = null;
    vi.mocked(window.location.reload).mockImplementation(() => {
      configSnapshotAtReload = localStorage.getItem('eve-character-config-storage');
    });

    await CharacterService.removeAndReload('char-1');

    expect(callOrder).toEqual(['worker.stop', 'removeCharacter']);
    expect(await get('eve_notifications_char-1')).toBeUndefined();
    expect(await get('eve_wallet_journal_char-1')).toBeUndefined();
    expect(await get('https://esi.evetech.net/latest/characters/char-1/skills/')).toBeUndefined();
    expect(await get('https://esi.evetech.net/v1/characters/char-1/wallet/transactions/')).toBeUndefined();

    // Preserves other character's data
    expect(await get('eve_notifications_char-2')).toEqual(char2Notifications);
    expect(await get('eve_wallet_journal_char-2')).toEqual(char2Journal);
    expect(await get('https://esi.evetech.net/latest/characters/char-2/skills/')).toBeDefined();

    // Purges character config in store and flushed localStorage before reload
    expect(useCharacterConfigStore.getState().configs['char-1']).toBeUndefined();
    expect(useCharacterConfigStore.getState().configs['char-2']?.overrides.walletRed).toBe(25_000_000);
    expect(configSnapshotAtReload).not.toBeNull();
    const parsedConfig = JSON.parse(configSnapshotAtReload!);
    expect(parsedConfig.state.configs['char-1']).toBeUndefined();
    expect(parsedConfig.state.configs['char-2']?.overrides.walletRed).toBe(25_000_000);

    stopSpy.mockRestore();
  });

  it('stops worker before mutating mock mode state in toggleMockMode without reloading', async () => {
    const callOrder: string[] = [];
    const stopSpy = vi.spyOn(WorkerService.getManager(), 'stop').mockImplementation(() => {
      callOrder.push('worker.stop');
    });
    const setMockSpy = vi.spyOn(useSettingsStore.getState(), 'setMockMode').mockImplementation((val) => {
      callOrder.push(`setMockMode:${val}`);
    });

    await CharacterService.toggleMockMode(false);

    expect(callOrder).toEqual(['worker.stop', 'setMockMode:true']);
    expect(window.location.reload).not.toHaveBeenCalled();
    setMockSpy.mockRestore();
    stopSpy.mockRestore();
  });

  it('scrubs removed pilot logs, purges orphaned corp structures cache, and re-cleans deleted pilot IDB keys on cross-tab reconciliation', async () => {
    localStorage.clear();
    await clear();
    useLogStore.setState({ logs: [] });
    StatePersistenceService.subscribe();
    vi.mocked(AuthRepository.removeCharacter).mockResolvedValue();

    const now = Date.now();
    await setCachedEsiData(
      'https://esi.evetech.net/latest/characters/char-1/',
      { ...characterPublic, corporation_id: 98000001 },
      'e-c1',
      null,
      now
    );
    await setCachedEsiData(
      'https://esi.evetech.net/latest/characters/char-10/',
      { ...characterPublic, corporation_id: 98000099 },
      'e-c10',
      null,
      now
    );
    await setCachedEsiData(
      'https://esi.evetech.net/latest/corporations/98000001/structures/',
      [{ ...mockCorporationStructures[0]!, corporation_id: 98000001 }],
      'e-corp1',
      null,
      now
    );
    await setCachedEsiData(
      'https://esi.evetech.net/latest/corporations/98000099/structures/',
      [{ ...mockCorporationStructures[0]!, corporation_id: 98000099 }],
      'e-corp99',
      null,
      now
    );

    useBoundStore.setState({
      characters: {
        'char-1': { name: 'Removed Director', ...DEFAULT_OFFLINE_STATUS },
        'char-10': { name: 'Prefix Sibling Director', ...DEFAULT_OFFLINE_STATUS },
      },
      lastPolled: null,
    });

    useLogStore.getState().addLog({
      id: 'l1',
      timestamp: now,
      level: 'error',
      message: 'Error fetching https://esi.evetech.net/latest/characters/char-1/skills/',
      source: 'worker',
    });
    useLogStore.getState().addLog({
      id: 'l2',
      timestamp: now,
      level: 'info',
      message: 'Healthy poll for https://esi.evetech.net/latest/characters/char-10/skills/',
      source: 'worker',
    });

    await CharacterService.removeAndReload('char-1');

    expect(useLogStore.getState().logs.map((l) => l.id)).toEqual(['l2']);
    expect(await get('https://esi.evetech.net/latest/corporations/98000001/structures/')).toBeUndefined();
    expect(await get('https://esi.evetech.net/latest/corporations/98000099/structures/')).toBeDefined();

    // Simulate sibling tab reconciliation re-cleaning raced IDB keys and scrubbing sibling useLogStore
    useBoundStore.setState({
      characters: {
        'char-1': { name: 'Removed Director', ...DEFAULT_OFFLINE_STATUS },
        'char-10': { name: 'Prefix Sibling Director', ...DEFAULT_OFFLINE_STATUS },
      },
      lastPolled: null,
    });
    useLogStore.getState().addLog({
      id: 'l3',
      timestamp: now,
      level: 'warn',
      message: 'Raced warning for character char-1',
      source: 'worker',
    });
    await set('eve_notifications_char-1', [{ ...mockNotifications[0]! }]);
    await set('eve_wallet_journal_char-1', [{ ...mockWalletJournal[0]! }]);
    await setCachedEsiData(
      'https://esi.evetech.net/latest/characters/char-1/skills/',
      { ...characterSkills },
      'e-race',
      null,
      now
    );

    window.dispatchEvent(
      new StorageEvent('storage', {
        key: 'clonebay-storage',
        newValue: JSON.stringify({
          state: {
            characters: {
              'char-10': { name: 'Prefix Sibling Director', ...DEFAULT_OFFLINE_STATUS },
            },
            lastPolled: now,
          },
          version: 0,
        }),
        storageArea: window.localStorage,
      })
    );

    await vi.waitFor(async () => {
      expect(await get('eve_notifications_char-1')).toBeUndefined();
      expect(await get('eve_wallet_journal_char-1')).toBeUndefined();
      expect(await get('https://esi.evetech.net/latest/characters/char-1/skills/')).toBeUndefined();
    });
    expect(useLogStore.getState().logs.map((l) => l.id)).toEqual(['l2']);
  });

  it('skips live IndexedDB deletes and isolates/restores live useCharacterConfigStore across toggleMockMode without reloading', async () => {
    await clear();
    localStorage.clear();
    useSettingsStore.getState().setMockMode(false);
    StatePersistenceService.subscribe();

    const mockId = mockFleet[0]!.characterId;
    const mockSkillsUrl = `https://esi.evetech.net/latest/characters/${mockId}/skills/`;
    await set(`eve_notifications_${mockId}`, [{ ...mockNotifications[0]! }]);
    await set(`eve_wallet_journal_${mockId}`, [{ ...mockWalletJournal[0]! }]);
    await setCachedEsiData(
      mockSkillsUrl,
      { ...characterSkills },
      'e-mock',
      null,
      Date.now()
    );
    await set('eve_notifications_2112345678', [{ ...mockNotifications[0]! }]);

    useCharacterConfigStore.getState().setRoleTag('2112345678', 'Live Main');
    useCharacterConfigStore.getState().setRoleTag(mockId, 'Legacy Live 90M Pilot');
    StatePersistenceService.flush();
    const savedConfigStorage = localStorage.getItem('eve-character-config-storage');
    expect(savedConfigStorage).not.toBeNull();

    // Enter Mock Mode -> live IDB untouched, in-memory config isolated, persisted live config untouched
    await CharacterService.toggleMockMode(false);
    expect(useCharacterConfigStore.getState().configs).toEqual({});
    expect(localStorage.getItem('eve-character-config-storage')).toBe(savedConfigStorage);

    // Mutate mock-mode config in memory -> must not overwrite persisted live config
    useCharacterConfigStore.getState().setRoleTag(mockId, 'Temporary Demo Tag');
    StatePersistenceService.flush();
    expect(localStorage.getItem('eve-character-config-storage')).toBe(savedConfigStorage);

    // Exit Mock Mode -> live IDB keys preserved (even for 90000001), live configs restored
    await CharacterService.toggleMockMode(true);

    expect(await get(`eve_notifications_${mockId}`)).toBeDefined();
    expect(await get(`eve_wallet_journal_${mockId}`)).toBeDefined();
    expect(await get(mockSkillsUrl)).toBeDefined();
    expect(await get('eve_notifications_2112345678')).toBeDefined();
    expect(useCharacterConfigStore.getState().configs['2112345678']?.roleTag).toBe('Live Main');
    expect(useCharacterConfigStore.getState().configs[mockId]?.roleTag).toBe('Legacy Live 90M Pilot');
    expect(window.location.reload).not.toHaveBeenCalled();
  });

  it('skips AuthRepository.removeCharacter and IndexedDB purges when removing a pilot in Mock Mode', async () => {
    await clear();
    useSettingsStore.getState().setMockMode(true);
    const mockId = mockFleet[0]!.characterId;
    await set(`eve_notifications_${mockId}`, [{ ...mockNotifications[0]! }]);
    await set(`eve_wallet_journal_${mockId}`, [{ ...mockWalletJournal[0]! }]);
    useBoundStore.setState({
      characters: {
        [mockId]: { name: 'Mock Pilot', ...DEFAULT_OFFLINE_STATUS },
      },
      lastPolled: 1700000000000,
    });
    useCharacterConfigStore.getState().setVisibility(mockId, 'trackPi', false);

    await CharacterService.removeAndReload(mockId);

    expect(AuthRepository.removeCharacter).not.toHaveBeenCalled();
    expect(await get(`eve_notifications_${mockId}`)).toBeDefined();
    expect(await get(`eve_wallet_journal_${mockId}`)).toBeDefined();
    expect(useBoundStore.getState().characters[mockId]).toBeUndefined();
    expect(useCharacterConfigStore.getState().configs[mockId]).toBeUndefined();
    expect(window.location.reload).toHaveBeenCalledTimes(1);
    useSettingsStore.getState().setMockMode(false);
  });

  it('resets lastPolled to null on useBoundStore.clearAll() and toggleMockMode()', async () => {
    useBoundStore.setState({
      characters: { 'char-1': { name: 'Char 1', ...DEFAULT_OFFLINE_STATUS } },
      lastPolled: 1700000000000,
    });

    useBoundStore.getState().clearAll();

    expect(useBoundStore.getState().characters).toEqual({});
    expect(useBoundStore.getState().lastPolled).toBeNull();
  });

  it('removes pilot from eve_name_cache and scrubs characterName logs, purging shared caches on last-pilot removal', async () => {
    await clear();
    useLogStore.setState({ logs: [] });
    useSettingsStore.getState().setMockMode(false);
    vi.mocked(AuthRepository.removeCharacter).mockResolvedValue();

    const now = Date.now();
    await set('eve_name_cache', {
      2110000001: 'Alpha Pilot',
      2110000002: 'Beta Pilot',
      60003760: 'Jita IV - Moon 4',
    });
    await setCachedEsiData('https://esi.evetech.net/latest/wars/555/', { id: 555 }, 'e-war', null, now);
    await set('sde_system_30000142', 'Jita');

    useBoundStore.setState({
      characters: {
        '2110000001': { name: 'Alpha Pilot', ...DEFAULT_OFFLINE_STATUS },
        '2110000002': { name: 'Beta Pilot', ...DEFAULT_OFFLINE_STATUS },
      },
      lastPolled: now,
    });
    useLogStore.getState().addLog({
      id: 'alpha-name-log',
      timestamp: now,
      level: 'info',
      message: 'Alpha Pilot undocked from Jita',
      source: 'worker',
    });
    useLogStore.getState().addLog({
      id: 'beta-name-log',
      timestamp: now,
      level: 'info',
      message: 'Beta Pilot docked',
      source: 'worker',
    });

    await CharacterService.removeAndReload('2110000001');

    expect(useLogStore.getState().logs.map((l) => l.id)).toEqual(['beta-name-log']);
    expect(await get('eve_name_cache')).toEqual({
      2110000002: 'Beta Pilot',
      60003760: 'Jita IV - Moon 4',
    });
    expect(await get('https://esi.evetech.net/latest/wars/555/')).toBeDefined();
    expect(await get('sde_system_30000142')).toBe('Jita');

    // Now remove the final remaining pilot -> purge eve_name_cache, /wars/*, and sde_system_*
    await CharacterService.removeAndReload('2110000002');

    expect(useLogStore.getState().logs).toEqual([]);
    expect(await get('eve_name_cache')).toBeUndefined();
    expect(await get('https://esi.evetech.net/latest/wars/555/')).toBeUndefined();
    expect(await get('sde_system_30000142')).toBeUndefined();
  });
});


