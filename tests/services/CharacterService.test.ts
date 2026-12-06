import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { clear, get, set } from 'idb-keyval';
import { CharacterService } from '../../src/services/CharacterService';
import { StatePersistenceService } from '../../src/services/StatePersistenceService';
import { WorkerService } from '../../src/services/WorkerService';
import { WorkerManager } from '../../src/workers/WorkerManager';
import * as AuthRepository from '../../src/auth/AuthRepository';
import { useBoundStore, DEFAULT_OFFLINE_STATUS } from '../../src/store/useBoundStore';
import { useCharacterConfigStore } from '../../src/store/useCharacterConfigStore';
import { useSettingsStore } from '../../src/store/useSettingsStore';
import { setCachedEsiData } from '../../src/services/esi/esiCache';
import mockNotifications from '../fixtures/mockNotifications.json';
import mockWalletJournal from '../fixtures/mockWalletJournal.json';
import characterSkills from '../fixtures/character_skills.json';
import characterTransactions from '../fixtures/character_transactions.json';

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

  it('flushes cleared characters and mock mode setting before reload in toggleMockMode', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    localStorage.clear();
    useSettingsStore.getState().setMockMode(true);
    StatePersistenceService.subscribe();

    useBoundStore.setState({
      characters: {
        'mock-pilot-1': { name: 'Mock Fleet Pilot', ...DEFAULT_OFFLINE_STATUS },
      },
      lastPolled: null,
    });
    StatePersistenceService.flush();

    let storageAtReload: string | null = null;
    let mockFlagAtReload: string | null = null;
    vi.mocked(window.location.reload).mockImplementation(() => {
      storageAtReload = localStorage.getItem('clonebay-storage');
      mockFlagAtReload = localStorage.getItem('eve_mock_mode');
    });

    await CharacterService.toggleMockMode(true);

    expect(mockFlagAtReload).toBe('false');
    expect(storageAtReload).not.toBeNull();
    expect(JSON.parse(storageAtReload!).state.characters).toEqual({});

    // Simulate reload hydration
    useBoundStore.setState({
      characters: { 'zombie': { name: 'Should Be Overwritten', ...DEFAULT_OFFLINE_STATUS } },
      lastPolled: null,
    });
    StatePersistenceService.hydrate();
    expect(useBoundStore.getState().characters).toEqual({});
    expect(useSettingsStore.getState().isMockMode).toBe(false);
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

  it('stops worker before mutating state and reloading in toggleMockMode', async () => {
    const callOrder: string[] = [];
    const stopSpy = vi.spyOn(WorkerService.getManager(), 'stop').mockImplementation(() => {
      callOrder.push('worker.stop');
    });
    vi.mocked(window.location.reload).mockImplementation(() => {
      callOrder.push('reload');
    });

    await CharacterService.toggleMockMode(false);

    expect(callOrder).toEqual(['worker.stop', 'reload']);
    stopSpy.mockRestore();
  });
});


