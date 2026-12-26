/* eslint-disable max-lines */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mockFleet } from '../../src/utils/mockFleet';
import * as AuthRepository from '../../src/auth/AuthRepository';
import { StatePersistenceService } from '../../src/services/StatePersistenceService';
import { WorkerService } from '../../src/services/WorkerService';
import { WorkerManager } from '../../src/workers/WorkerManager';
import * as BoundStoreModule from '../../src/store/useBoundStore';
import { useBoundStore } from '../../src/store/useBoundStore';
import { useCharacterConfigStore } from '../../src/store/useCharacterConfigStore';
import { useLogStore } from '../../src/store/useLogStore';
import { useSettingsStore } from '../../src/store/useSettingsStore';
import { DEFAULT_OFFLINE_STATUS } from '../../src/store/slices/types';

describe('StatePersistenceService', () => {
  const originalLocation = window.location;

  beforeEach(() => {
    vi.useFakeTimers();
    Object.defineProperty(window, 'location', {
      writable: true,
      value: { ...originalLocation, reload: vi.fn() },
    });
    localStorage.clear();
    useBoundStore.setState({ characters: {}, lastPolled: null });
    useCharacterConfigStore.setState({ configs: {} });
    useLogStore.setState({ logs: [] });
    useSettingsStore.getState().resetToDefaults();
    StatePersistenceService.cleanup();
  });

  afterEach(() => {
    WorkerManager.resetForTests();
    StatePersistenceService.cleanup();
    Object.defineProperty(window, 'location', {
      writable: true,
      value: originalLocation,
    });
    vi.useRealTimers();
    localStorage.clear();
  });

  const seedPilot = (id: string, name: string) => {
    useBoundStore.getState().updateCharacterStatus(id, { ...DEFAULT_OFFLINE_STATUS, name });
  };

  const seedLog = (id: string, message: string, level: 'info' | 'warn' | 'error' = 'info', source: 'main' | 'worker' = 'worker') => {
    useLogStore.getState().addLog({ id, timestamp: 1700000000000, level, message, source });
  };

  it('persists log store and character store independently when both update within debounce window', () => {
    StatePersistenceService.subscribe();
    seedLog('log-1', 'Failed to refresh token', 'error', 'worker');

    // Character store updates 50ms later (inside the 1000ms debounce window)
    vi.advanceTimersByTime(50);
    seedPilot('char-1', 'Test Pilot');

    vi.advanceTimersByTime(1500);

    const savedLogs = localStorage.getItem('eve-log-store');
    const savedChars = localStorage.getItem('clonebay-storage');

    expect(savedLogs).not.toBeNull();
    expect(savedChars).not.toBeNull();
    expect(JSON.parse(savedLogs!).state.logs).toHaveLength(1);
    expect(JSON.parse(savedLogs!).state.logs[0].message).toBe('Failed to refresh token');
    expect(JSON.parse(savedChars!).state.characters['char-1'].name).toBe('Test Pilot');
  });

  it('synchronously flushes pending debounced writes via flush() and cancels scheduled timers', () => {
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');
    StatePersistenceService.subscribe();
    seedPilot('char-1', 'Flush Pilot');

    expect(localStorage.getItem('clonebay-storage')).toBeNull();

    StatePersistenceService.flush();

    const savedChars = localStorage.getItem('clonebay-storage');
    expect(savedChars).not.toBeNull();
    expect(JSON.parse(savedChars!).state.characters['char-1'].name).toBe('Flush Pilot');
    expect(setItemSpy).toHaveBeenCalledTimes(1);

    // Advancing past the original debounce window must not double-write
    vi.advanceTimersByTime(2000);
    expect(setItemSpy).toHaveBeenCalledTimes(1);
    setItemSpy.mockRestore();
  });

  it('flushes pending debounced writes on pagehide and unregisters the listener on cleanup', () => {
    StatePersistenceService.subscribe();
    seedPilot('char-1', 'PageHide Pilot');
    expect(localStorage.getItem('clonebay-storage')).toBeNull();

    window.dispatchEvent(new Event('pagehide'));

    const saved = localStorage.getItem('clonebay-storage');
    expect(saved).not.toBeNull();
    expect(JSON.parse(saved!).state.characters['char-1'].name).toBe('PageHide Pilot');

    localStorage.clear();
    StatePersistenceService.cleanup();
    seedPilot('char-2', 'After Cleanup');
    window.dispatchEvent(new Event('pagehide'));
    expect(localStorage.getItem('clonebay-storage')).toBeNull();
  });

  it('cancels pending timers and resets all four stores via cancelAll() and resetAllStores() without re-persisting', () => {
    StatePersistenceService.subscribe();
    seedPilot('char-1', 'Secret Pilot');
    useBoundStore.getState().setLastPolled(1700000000000);
    useCharacterConfigStore.getState().setOverride('char-1', 'walletRed', 50_000_000);
    seedLog('log-secret', 'Diagnostic entry', 'info', 'main');
    useSettingsStore.getState().setMockMode(true);
    useSettingsStore.getState().setWalletYellowThreshold(999_000_000);

    StatePersistenceService.cancelAll();
    StatePersistenceService.resetAllStores();

    expect(useBoundStore.getState().characters).toEqual({});
    expect(useBoundStore.getState().lastPolled).toBeNull();
    expect(useCharacterConfigStore.getState().configs).toEqual({});
    expect(useLogStore.getState().logs).toEqual([]);
    expect(useSettingsStore.getState().isMockMode).toBe(false);
    expect(useSettingsStore.getState().walletYellowThreshold).toBe(500_000_000);

    // Even after advancing timers past debounce window, nothing is written to localStorage
    vi.advanceTimersByTime(3000);
    expect(localStorage.getItem('clonebay-storage')).toBeNull();
    expect(localStorage.getItem('eve-character-config-storage')).toBeNull();
    expect(localStorage.getItem('eve-log-store')).toBeNull();
    expect(localStorage.getItem('clonebay-settings')).toBeNull();
  });

  it('stops QuotaExceededError -> logger.error -> eve-log-store infinite recursion', () => {
    const quotaErr = new DOMException('Quota exceeded', 'QuotaExceededError');
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw quotaErr;
    });

    StatePersistenceService.subscribe();
    seedPilot('char-1', 'Quota Pilot');

    // Trigger initial 1000ms debounce
    vi.advanceTimersByTime(1000);
    expect(setItemSpy).toHaveBeenCalledTimes(1);

    // Advance 10 full seconds; recursion must NOT re-trigger setItem every 1000ms
    vi.advanceTimersByTime(10_000);
    expect(setItemSpy).toHaveBeenCalledTimes(1);

    // Also verify direct eve-log-store persistence failure does not loop
    seedLog('log-direct', 'Direct log while full', 'warn', 'worker');
    vi.advanceTimersByTime(10_000);
    expect(setItemSpy).toHaveBeenCalledTimes(2);

    setItemSpy.mockRestore();
  });

  const dispatchStorage = (
    key: string | null,
    newValue: string | null = null,
    storageArea: Storage = window.localStorage
  ) => {
    window.dispatchEvent(new StorageEvent('storage', { key, newValue, storageArea }));
  };

  const toStoredJson = (state: unknown) => JSON.stringify({ state, version: 0 });

  it('stops worker, cancels pending timers, and resets all stores without re-persisting on cross-tab wipe (key === null)', () => {
    StatePersistenceService.subscribe();
    const stopSpy = vi.spyOn(WorkerService.getManager(), 'stop');

    useBoundStore.getState().updateCharacterStatus('char-1', { ...DEFAULT_OFFLINE_STATUS, name: 'Wiped Pilot' });
    useBoundStore.getState().setLastPolled(1700000000000);
    useCharacterConfigStore.getState().setVisibility('char-1', 'trackPi', false);
    useLogStore.getState().addLog({ id: 'log-wipe', timestamp: 1700000000000, level: 'info', message: 'Pre-wipe', source: 'main' });
    useSettingsStore.getState().setMockMode(true);

    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');
    dispatchStorage(null);

    expect(stopSpy).toHaveBeenCalledTimes(1);
    expect(useBoundStore.getState().characters).toEqual({});
    expect(useBoundStore.getState().lastPolled).toBeNull();
    expect(useCharacterConfigStore.getState().configs).toEqual({});
    expect(useLogStore.getState().logs).toEqual([]);
    expect(useSettingsStore.getState().isMockMode).toBe(false);

    vi.advanceTimersByTime(5000);
    expect(setItemSpy).not.toHaveBeenCalled();

    stopSpy.mockRestore();
    setItemSpy.mockRestore();
  });

  it('reconciles cross-tab character and config deletions without re-entrancy writes or deleted-pilot resurrection', () => {
    StatePersistenceService.subscribe();
    const restartSpy = vi.spyOn(WorkerService.getManager(), 'restartIfRunning');

    useBoundStore.getState().updateMultipleCharacters({
      'char-1': { ...DEFAULT_OFFLINE_STATUS, name: 'Deleted In Tab A', isk: 100_000_000 },
      'char-2': { ...DEFAULT_OFFLINE_STATUS, name: 'Kept Pilot', isk: 200_000_000 },
    });
    useCharacterConfigStore.getState().setVisibility('char-1', 'trackMail', false);
    useCharacterConfigStore.getState().setOverride('char-2', 'walletRed', 40_000_000);

    vi.advanceTimersByTime(200);
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');

    dispatchStorage(
      'clonebay-storage',
      toStoredJson({
        characters: { 'char-2': { ...DEFAULT_OFFLINE_STATUS, name: 'Kept Pilot', isk: 250_000_000 } },
        lastPolled: 1700000009000,
      })
    );
    dispatchStorage(
      'eve-character-config-storage',
      toStoredJson({
        configs: {
          'char-2': {
            visibility: { trackSkills: true, trackPi: true, trackIndy: true, trackMail: true, trackWar: true },
            overrides: { walletRed: 40_000_000 },
          },
        },
      })
    );

    expect(restartSpy).toHaveBeenCalledTimes(1);
    expect(useBoundStore.getState().characters['char-1']).toBeUndefined();
    expect(useBoundStore.getState().characters['char-2']?.isk).toBe(250_000_000);
    expect(useBoundStore.getState().lastPolled).toBe(1700000009000);
    expect(useCharacterConfigStore.getState().configs['char-1']).toBeUndefined();
    expect(useCharacterConfigStore.getState().configs['char-2']?.overrides.walletRed).toBe(40_000_000);

    vi.advanceTimersByTime(5000);
    expect(setItemSpy).not.toHaveBeenCalled();

    useBoundStore.getState().setLastPolled(1700000069000);
    vi.advanceTimersByTime(1500);
    expect(setItemSpy).toHaveBeenCalledTimes(1);
    const parsedAfterPoll = JSON.parse(localStorage.getItem('clonebay-storage')!);
    expect(parsedAfterPoll.state.characters['char-1']).toBeUndefined();
    expect(parsedAfterPoll.state.characters['char-2']?.name).toBe('Kept Pilot');
    expect(parsedAfterPoll.state.lastPolled).toBe(1700000069000);

    restartSpy.mockRestore();
    setItemSpy.mockRestore();
  });

  it('ignores sessionStorage events, handles key removal (newValue === null), and unregisters listener on cleanup()', () => {
    StatePersistenceService.subscribe();
    useBoundStore.getState().updateCharacterStatus('char-1', { ...DEFAULT_OFFLINE_STATUS, name: 'Active Pilot' });
    StatePersistenceService.flush();

    dispatchStorage('clonebay-storage', null, window.sessionStorage);
    expect(useBoundStore.getState().characters['char-1']?.name).toBe('Active Pilot');

    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');
    dispatchStorage('clonebay-storage', null);
    expect(useBoundStore.getState().characters).toEqual({});
    expect(useBoundStore.getState().lastPolled).toBeNull();
    vi.advanceTimersByTime(2000);
    expect(setItemSpy).not.toHaveBeenCalled();

    useBoundStore.getState().updateCharacterStatus('char-after', { ...DEFAULT_OFFLINE_STATUS, name: 'Post Cleanup Pilot' });
    StatePersistenceService.cleanup();
    dispatchStorage(null);
    expect(useBoundStore.getState().characters['char-after']?.name).toBe('Post Cleanup Pilot');

    setItemSpy.mockRestore();
  });

  it('stops worker, cancels pending writes, clears roster, and reloads once when another tab toggles Mock Mode', () => {
    StatePersistenceService.subscribe();
    const stopSpy = vi.spyOn(WorkerService.getManager(), 'stop');

    seedPilot('2112345678', 'Live Pilot');
    vi.advanceTimersByTime(200);

    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');

    dispatchStorage('eve_mock_mode', 'true');
    dispatchStorage(
      'clonebay-settings',
      toStoredJson({
        walletYellowThreshold: 400_000_000,
        walletRedThreshold: 80_000_000,
        isMockMode: true,
      })
    );

    expect(stopSpy).toHaveBeenCalledTimes(1);
    expect(useSettingsStore.getState().isMockMode).toBe(true);
    expect(useSettingsStore.getState().walletYellowThreshold).toBe(400_000_000);
    expect(useSettingsStore.getState().walletRedThreshold).toBe(80_000_000);
    expect(useBoundStore.getState().characters).toEqual({});
    expect(window.location.reload).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(5000);
    expect(setItemSpy).not.toHaveBeenCalled();

    stopSpy.mockRestore();
    setItemSpy.mockRestore();
  });

  it('blocks mock-fleet storage events and cross-mode snapshots from polluting a live-mode tab', () => {
    const mockCharacters = Object.fromEntries(
      mockFleet.map((pilot) => [
        pilot.characterId,
        { ...DEFAULT_OFFLINE_STATUS, name: pilot.characterName, isk: pilot.isk },
      ])
    );

    localStorage.setItem('eve_mock_mode', 'false');
    localStorage.setItem(
      'clonebay-storage',
      JSON.stringify({
        state: { characters: mockCharacters, lastPolled: 1700000050000 },
        version: 0,
        isMockMode: true,
      })
    );

    StatePersistenceService.init();
    expect(useSettingsStore.getState().isMockMode).toBe(false);
    expect(useBoundStore.getState().characters).toEqual({});

    seedPilot('2112345678', 'Live Main');
    StatePersistenceService.flush();

    // Fire storage event carrying the 4 mock pilots from a Mock-Mode tab into this Live-Mode tab
    dispatchStorage(
      'clonebay-storage',
      JSON.stringify({
        state: { characters: mockCharacters, lastPolled: 1700000099000 },
        version: 0,
        isMockMode: true,
      })
    );

    expect(Object.keys(useBoundStore.getState().characters)).toEqual(['2112345678']);
    expect(window.location.reload).not.toHaveBeenCalled();

    useBoundStore.getState().setLastPolled(1700000120000);
    StatePersistenceService.flush();
    const persistedLive = JSON.parse(localStorage.getItem('clonebay-storage')!);
    expect(persistedLive.isMockMode).toBe(false);
    expect(Object.keys(persistedLive.state.characters)).toEqual(['2112345678']);

    // Also verify if localStorage eve_mock_mode flipped before clonebay-storage arrived without isMockMode tag
    localStorage.setItem('eve_mock_mode', 'true');
    dispatchStorage(
      'clonebay-storage',
      toStoredJson({ characters: mockCharacters, lastPolled: 1700000150000 })
    );
    expect(useSettingsStore.getState().isMockMode).toBe(true);
    expect(useBoundStore.getState().characters).toEqual({});
    expect(window.location.reload).toHaveBeenCalledTimes(1);
  });

  it('re-clears IndexedDB after stopping worker on cross-tab wipe without mutating useLogStore on IDB error', async () => {
    StatePersistenceService.subscribe();
    const order: string[] = [];
    const stopSpy = vi.spyOn(WorkerService.getManager(), 'stop').mockImplementation(() => {
      order.push('worker.stop');
    });
    const clearIdbSpy = vi
      .spyOn(AuthRepository, 'clearAuthDictionary')
      .mockImplementationOnce(async () => {
        order.push('clearAuthDictionary');
        throw new AuthRepository.StorageError('Cross-tab IDB race');
      });
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    seedPilot('char-1', 'Sibling Tab Pilot');
    seedLog('log-1', 'Pre-wipe sibling log');

    dispatchStorage(null);
    await Promise.resolve();
    await Promise.resolve();

    expect(order).toEqual(['worker.stop', 'clearAuthDictionary']);
    expect(useLogStore.getState().logs).toEqual([]);
    vi.advanceTimersByTime(5000);
    expect(localStorage.getItem('eve-log-store')).toBeNull();

    warnSpy.mockRestore();
    clearIdbSpy.mockRestore();
    stopSpy.mockRestore();
  });

  it('resets useBoundStore serialization cache on resetAllStores, cross-tab reconciliation, and mode switch', () => {
    StatePersistenceService.subscribe();
    seedPilot('char-1', 'Cached PII Pilot');
    const preWipeSnapshot = useBoundStore.getState();
    const preWipeSerialized = BoundStoreModule.serializeCharacterState(preWipeSnapshot);
    expect(BoundStoreModule.serializeCharacterState(preWipeSnapshot)).toBe(preWipeSerialized);

    StatePersistenceService.resetAllStores();
    const afterReset = BoundStoreModule.serializeCharacterState(preWipeSnapshot);
    expect(afterReset).not.toBe(preWipeSerialized);

    // Cross-tab character reconciliation must also invalidate memoized serialized characters
    dispatchStorage(
      'clonebay-storage',
      toStoredJson({
        characters: { 'char-2': { ...DEFAULT_OFFLINE_STATUS, name: 'Tab B Pilot' } },
        lastPolled: 1700000099000,
      })
    );
    const afterReconcile = BoundStoreModule.serializeCharacterState(preWipeSnapshot);
    expect(afterReconcile).not.toBe(afterReset);

    // Cross-tab mode switch must also invalidate memoized serialized characters
    dispatchStorage('eve_mock_mode', 'true');
    const afterModeSwitch = BoundStoreModule.serializeCharacterState(preWipeSnapshot);
    expect(afterModeSwitch).not.toBe(afterReconcile);
  });

  it('rejects corrupted localStorage payloads during hydrate() and cross-tab events while avoiding eve-log-store logger recursion', () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    // 1. Corrupted eve-log-store (non-array logs) must warn via console.warn and NOT pollute useLogStore
    localStorage.setItem('eve-log-store', JSON.stringify({ state: { logs: 'corrupted' }, version: 0 }));
    // 2. Corrupted clonebay-settings (yellow <= red) must preserve safe 500m / 100m defaults
    localStorage.setItem(
      'clonebay-settings',
      JSON.stringify({
        state: { walletYellowThreshold: 50, walletRedThreshold: 100, isMockMode: false },
        version: 0,
      })
    );
    // 3. Corrupted eve-character-config-storage (unknown key) must preserve empty configs
    localStorage.setItem(
      'eve-character-config-storage',
      JSON.stringify({
        state: {
          configs: {
            'char-1': {
              visibility: { trackSkills: true, trackPi: true, trackIndy: true, trackMail: true },
              overrides: {},
              injected: true,
            },
          },
        },
        version: 0,
      })
    );
    // 4. Corrupted clonebay-storage (invalid status value) must preserve empty characters
    localStorage.setItem(
      'clonebay-storage',
      JSON.stringify({
        state: {
          characters: { 'char-1': { ...DEFAULT_OFFLINE_STATUS, skills: 'Purple' } },
          lastPolled: null,
        },
        version: 0,
      })
    );

    useLogStore.setState({ logs: [] });
    // Hydrate eve-log-store alone first to prove zero logger.error recursion into useLogStore
    localStorage.removeItem('clonebay-settings');
    localStorage.removeItem('eve-character-config-storage');
    localStorage.removeItem('clonebay-storage');
    StatePersistenceService.hydrate();
    expect(warnSpy).toHaveBeenCalled();
    expect(useLogStore.getState().logs).toEqual([]);

    // Now hydrate with corrupted settings, config, and bound store payloads
    localStorage.removeItem('eve-log-store');
    localStorage.setItem(
      'clonebay-settings',
      JSON.stringify({
        state: { walletYellowThreshold: 50, walletRedThreshold: 100, isMockMode: false },
        version: 0,
      })
    );
    localStorage.setItem(
      'eve-character-config-storage',
      JSON.stringify({
        state: { configs: { 'char-1': { visibility: {}, overrides: {} } } },
        version: 0,
      })
    );
    localStorage.setItem(
      'clonebay-storage',
      JSON.stringify({
        state: {
          characters: { 'char-1': { ...DEFAULT_OFFLINE_STATUS, unknownKey: 123 } },
          lastPolled: null,
        },
        version: 0,
      })
    );
    StatePersistenceService.hydrate();

    expect(useSettingsStore.getState().walletYellowThreshold).toBe(500_000_000);
    expect(useSettingsStore.getState().walletRedThreshold).toBe(100_000_000);
    expect(useCharacterConfigStore.getState().configs).toEqual({});
    expect(useBoundStore.getState().characters).toEqual({});

    // Cross-tab StorageEvent corruption checks (unknown envelope key, invalid thresholds, invalid character)
    StatePersistenceService.subscribe();
    seedPilot('char-valid', 'Keep Valid');
    dispatchStorage(
      'clonebay-settings',
      JSON.stringify({
        state: { walletYellowThreshold: 10, walletRedThreshold: 500, isMockMode: false },
        version: 0,
      })
    );
    dispatchStorage(
      'clonebay-storage',
      JSON.stringify({
        state: { characters: {}, lastPolled: null },
        version: 0,
        unexpectedEnvelopeKey: 'evil',
      })
    );
    dispatchStorage(
      'eve-character-config-storage',
      JSON.stringify({
        state: { configs: { 'char-1': { visibility: { trackSkills: 'yes' }, overrides: {} } } },
        version: 0,
      })
    );

    expect(useSettingsStore.getState().walletYellowThreshold).toBe(500_000_000);
    expect(useBoundStore.getState().characters['char-valid']?.name).toBe('Keep Valid');
    expect(useCharacterConfigStore.getState().configs).toEqual({});

    // Legacy downtime null optional fields normalize cleanly to undefined on hydrate without dropping pilot
    localStorage.setItem(
      'clonebay-storage',
      JSON.stringify({
        state: {
          characters: {
            'char-downtime': {
              ...DEFAULT_OFFLINE_STATUS,
              name: 'Downtime Survivor',
              isk: null,
              location: null,
              ship: null,
              clones: null,
              fatigue: null,
            },
          },
          lastPolled: 1700000000000,
        },
        version: 0,
      })
    );
    StatePersistenceService.hydrate();
    expect(useBoundStore.getState().characters['char-downtime']?.name).toBe('Downtime Survivor');
    expect(useBoundStore.getState().characters['char-downtime']?.isk).toBeUndefined();

    warnSpy.mockRestore();
  });

  it('clears sessionStorage directly on cross-tab wipe (key === null) without writing to localStorage and gates post-wipe warnings in production', async () => {
    StatePersistenceService.subscribe();
    sessionStorage.setItem('oauth_state', 'stale-pkce-state');
    sessionStorage.setItem('code_verifier', 'stale-pkce-verifier');

    const epochBefore = StatePersistenceService.getWipeEpoch();
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');
    const clearIdbSpy = vi
      .spyOn(AuthRepository, 'clearAuthDictionary')
      .mockRejectedValueOnce(new AuthRepository.StorageError('IDB race in prod'));
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

    vi.stubEnv('PROD', true);
    try {
      dispatchStorage(null);
      await Promise.resolve();
      await Promise.resolve();

      expect(sessionStorage.getItem('oauth_state')).toBeNull();
      expect(sessionStorage.getItem('code_verifier')).toBeNull();
      expect(StatePersistenceService.getWipeEpoch()).toBeGreaterThan(epochBefore);
      expect(setItemSpy).not.toHaveBeenCalled();
      expect(warnSpy).not.toHaveBeenCalled();
      expect(useLogStore.getState().logs).toEqual([]);
    } finally {
      vi.unstubAllEnvs();
      warnSpy.mockRestore();
      clearIdbSpy.mockRestore();
      setItemSpy.mockRestore();
    }
  });

  it('routes cross-tab single-pilot IDB cleanup failures through logger.error', async () => {
    const NotificationRepo = await import('../../src/repositories/NotificationRepository');
    const deleteNotifSpy = vi
      .spyOn(NotificationRepo, 'deleteCharacterNotifications')
      .mockRejectedValueOnce(new Error('IDB delete boom'));

    StatePersistenceService.subscribe();
    seedPilot('char-1', 'Deleted Pilot');
    seedPilot('char-2', 'Remaining Pilot');

    dispatchStorage(
      'clonebay-storage',
      toStoredJson({
        characters: { 'char-2': { ...DEFAULT_OFFLINE_STATUS, name: 'Remaining Pilot' } },
        lastPolled: 1700000009000,
      })
    );

    await Promise.resolve();
    await Promise.resolve();

    const errorLogs = useLogStore.getState().logs.filter((entry) => entry.level === 'error');
    expect(errorLogs).toHaveLength(1);
    expect(errorLogs[0]?.message).toContain('char-1');

    deleteNotifSpy.mockRestore();
  });

  it('cancels pending eve-log-store timer on cross-tab character removal and reconciles cross-tab eve-log-store updates without ping-pong writes', () => {
    StatePersistenceService.subscribe();
    seedPilot('2110000001', 'Alpha Pilot');
    seedPilot('2110000002', 'Beta Pilot');
    seedLog('pending-alpha', 'Alpha Pilot pending log');
    seedLog('pending-beta', 'Beta Pilot pending log');

    // Pending eve-log-store timer is armed (200ms < 1000ms)
    vi.advanceTimersByTime(200);
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');

    // Tab A deletes 2110000001 -> Tab B reconciles clonebay-storage
    dispatchStorage(
      'clonebay-storage',
      toStoredJson({
        characters: { '2110000002': { ...DEFAULT_OFFLINE_STATUS, name: 'Beta Pilot' } },
        lastPolled: 1700000010000,
      })
    );

    expect(useLogStore.getState().logs.map((l) => l.id)).toEqual(['pending-beta']);

    // Advancing past debounce must NOT flush the stale pre-scrub pending eve-log-store write
    vi.advanceTimersByTime(2000);
    expect(setItemSpy).not.toHaveBeenCalled();

    // Tab A purges logs via /debug -> Tab B reconciles eve-log-store with zero ping-pong writes
    dispatchStorage('eve-log-store', toStoredJson({ logs: [] }));
    expect(useLogStore.getState().logs).toEqual([]);
    vi.advanceTimersByTime(2000);
    expect(setItemSpy).not.toHaveBeenCalled();

    // Tab A syncs a new log entry, then removes eve-log-store key (newValue === null)
    dispatchStorage(
      'eve-log-store',
      toStoredJson({
        logs: [
          {
            id: 'synced-log',
            timestamp: 1700000015000,
            level: 'info',
            message: 'Synced from Tab A',
            source: 'main',
          },
        ],
      })
    );
    expect(useLogStore.getState().logs.map((l) => l.id)).toEqual(['synced-log']);
    dispatchStorage('eve-log-store', null);
    expect(useLogStore.getState().logs).toEqual([]);
    vi.advanceTimersByTime(2000);
    expect(setItemSpy).not.toHaveBeenCalled();

    setItemSpy.mockRestore();
  });

  it('suppresses clonebay-storage writes while isMockMode is true and restores live fleet via restoreLiveBoundStore', () => {
    StatePersistenceService.subscribe();
    seedPilot('2112345678', 'Saved Live Pilot');
    StatePersistenceService.flush();

    const savedLiveBeforeMock = localStorage.getItem('clonebay-storage');
    expect(savedLiveBeforeMock).not.toBeNull();
    expect(JSON.parse(savedLiveBeforeMock!).state.characters['2112345678']?.name).toBe('Saved Live Pilot');

    // Enter Mock Mode and populate demo pilots in memory
    useSettingsStore.getState().setMockMode(true);
    useBoundStore.getState().clearAll();
    seedPilot('90000001', 'Omega Green');
    vi.advanceTimersByTime(2000);
    StatePersistenceService.flush();

    // Saved live clonebay-storage must remain completely untouched
    expect(localStorage.getItem('clonebay-storage')).toBe(savedLiveBeforeMock);

    // Exit Mock Mode and restore live fleet in-place
    useSettingsStore.getState().setMockMode(false);
    StatePersistenceService.restoreLiveBoundStore();
    expect(Object.keys(useBoundStore.getState().characters)).toEqual(['2112345678']);
    expect(useBoundStore.getState().characters['2112345678']?.name).toBe('Saved Live Pilot');
  });

  it('clears wiped-idle state without prematurely starting WorkerManager when cross-tab reconcileBoundStore hydrates live pilots', () => {
    StatePersistenceService.subscribe();
    StatePersistenceService.resetAllStores();
    expect(StatePersistenceService.isWipedIdleState()).toBe(true);

    WorkerService.getManager().stop();
    const startSpy = vi.spyOn(WorkerService.getManager(), 'start');

    dispatchStorage(
      'clonebay-storage',
      JSON.stringify({
        state: {
          characters: { '2119999999': { ...DEFAULT_OFFLINE_STATUS, name: 'Tab A Signed-In Pilot' } },
          lastPolled: 1700000100000,
        },
        version: 0,
        isMockMode: false,
      })
    );

    expect(useBoundStore.getState().characters['2119999999']?.name).toBe('Tab A Signed-In Pilot');
    expect(StatePersistenceService.isWipedIdleState()).toBe(false);
    expect(startSpy).not.toHaveBeenCalled();
    startSpy.mockRestore();
  });

  it('resets useToastStore timers and pending useConfirmStore dialogs inside resetAllStores()', async () => {
    const { useToastStore } = await import('../../src/hooks/use-toast');
    const { requestConfirm, useConfirmStore } = await import('../../src/hooks/useConfirm');

    useToastStore.getState().addToast({ title: 'Stale Toast', duration: 2000 });
    const pendingConfirm = requestConfirm({
      title: 'Open Confirm',
      description: 'Should cancel on wipe',
    });

    expect(useToastStore.getState().toasts).toHaveLength(1);
    expect(useConfirmStore.getState().pending).not.toBeNull();

    StatePersistenceService.resetAllStores();

    expect(useToastStore.getState().toasts).toEqual([]);
    expect(useConfirmStore.getState().pending).toBeNull();
    await expect(pendingConfirm).resolves.toBe(false);
  });
});
