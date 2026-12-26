import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useDataWipe } from '../../src/hooks/useDataWipe';
import { useConfirmStore } from '../../src/hooks/useConfirm';
import { useToastStore } from '../../src/hooks/use-toast';
import * as AuthRepository from '../../src/auth/AuthRepository';
import { BrowserStorageService } from '../../src/services/BrowserStorageService';
import { StatePersistenceService } from '../../src/services/StatePersistenceService';
import { WorkerService } from '../../src/services/WorkerService';
import { WorkerManager } from '../../src/workers/WorkerManager';
import { useBoundStore, DEFAULT_OFFLINE_STATUS } from '../../src/store/useBoundStore';
import { useCharacterConfigStore } from '../../src/store/useCharacterConfigStore';
import { useLogStore } from '../../src/store/useLogStore';
import { useSettingsStore } from '../../src/store/useSettingsStore';

const mockPush = vi.fn();
vi.mock('../../src/lib/navigation', () => ({
  useAppRouter: () => ({ push: mockPush, replace: vi.fn() }),
}));

vi.mock('../../src/auth/AuthRepository', () => ({
  clearAuthDictionary: vi.fn(),
}));

vi.mock('../../src/services/BrowserStorageService', () => ({
  BrowserStorageService: {
    clearAllStorage: vi.fn(),
  },
}));

async function triggerAndRespond(
  handleWipeData: (message: string) => Promise<boolean>,
  message: string,
  confirmed: boolean
): Promise<boolean> {
  let promise!: Promise<boolean>;
  act(() => {
    promise = handleWipeData(message);
  });
  expect(useConfirmStore.getState().pending?.description).toBe(message);
  let didWipe = false;
  await act(async () => {
    useConfirmStore.getState().respond(confirmed);
    didWipe = await promise;
  });
  return didWipe;
}

describe('useDataWipe', () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  afterEach(() => {
    WorkerManager.resetForTests();
    StatePersistenceService.cleanup();
    vi.useRealTimers();
    localStorage.clear();
  });

  it('wipes all data, stops the worker first, and returns true on confirm', async () => {
    const callOrder: string[] = [];
    const stopSpy = vi.spyOn(WorkerService.getManager(), 'stop').mockImplementation(() => {
      callOrder.push('worker.stop');
    });
    vi.mocked(AuthRepository.clearAuthDictionary).mockImplementation(async () => {
      callOrder.push('clearAuthDictionary');
    });

    const { result } = renderHook(() => useDataWipe());
    const didWipe = await triggerAndRespond(result.current.handleWipeData, 'Are you sure?', true);

    expect(didWipe).toBe(true);
    expect(stopSpy).toHaveBeenCalledTimes(1);
    expect(callOrder).toEqual(['worker.stop', 'clearAuthDictionary']);
    expect(AuthRepository.clearAuthDictionary).toHaveBeenCalledTimes(1);
    expect(BrowserStorageService.clearAllStorage).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith('/');

    stopSpy.mockRestore();
  });

  it('returns false without wiping or stopping worker when confirm is cancelled', async () => {
    const stopSpy = vi.spyOn(WorkerService.getManager(), 'stop');

    const { result } = renderHook(() => useDataWipe());
    const didWipe = await triggerAndRespond(result.current.handleWipeData, 'Cancel me?', false);

    expect(didWipe).toBe(false);
    expect(stopSpy).not.toHaveBeenCalled();
    expect(AuthRepository.clearAuthDictionary).not.toHaveBeenCalled();
    expect(BrowserStorageService.clearAllStorage).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();

    stopSpy.mockRestore();
  });

  it('returns false and dispatches error toast when storage wipe throws', async () => {
    vi.mocked(AuthRepository.clearAuthDictionary).mockRejectedValueOnce(new Error('IDB locked'));

    const { result } = renderHook(() => useDataWipe());
    const didWipe = await triggerAndRespond(result.current.handleWipeData, 'Fail wipe?', true);

    expect(didWipe).toBe(false);
    expect(useToastStore.getState().toasts).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'error',
          description: 'CRITICAL ERROR: Failed to wipe data. Tokens may still exist.',
        }),
      ])
    );
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('cancels pending persistence timers and resets all four stores so wiped PII and logs never resurrect', async () => {
    vi.useFakeTimers();
    vi.mocked(AuthRepository.clearAuthDictionary).mockResolvedValue();
    vi.mocked(BrowserStorageService.clearAllStorage).mockImplementation(() => {
      localStorage.clear();
      sessionStorage.clear();
    });

    StatePersistenceService.subscribe();

    useBoundStore.getState().updateCharacterStatus('char-pii', {
      ...DEFAULT_OFFLINE_STATUS,
      name: 'Sensitive Pilot',
      isk: 12_345_678_900,
      locationName: '1DQ1-A',
      mailContext: { unreadSubjects: ['Top Secret Corp Mail'] },
    });
    useBoundStore.getState().setLastPolled(1700000000000);
    useCharacterConfigStore.getState().setVisibility('char-pii', 'trackMail', false);
    useLogStore.getState().addLog({
      id: 'log-pii',
      timestamp: 1700000000000,
      level: 'info',
      message: 'Sensitive log message',
      source: 'worker',
    });
    useSettingsStore.getState().setMockMode(true);

    const { result } = renderHook(() => useDataWipe());
    await triggerAndRespond(result.current.handleWipeData, 'Confirm total wipe?', true);

    act(() => {
      vi.advanceTimersByTime(5000);
    });

    expect(useBoundStore.getState().characters).toEqual({});
    expect(useBoundStore.getState().lastPolled).toBeNull();
    expect(useCharacterConfigStore.getState().configs).toEqual({});
    expect(useLogStore.getState().logs).toEqual([]);
    expect(useSettingsStore.getState().isMockMode).toBe(false);

    expect(localStorage.getItem('clonebay-storage')).toBeNull();
    expect(localStorage.getItem('eve-character-config-storage')).toBeNull();
    expect(localStorage.getItem('eve-log-store')).toBeNull();
    expect(localStorage.getItem('clonebay-settings')).toBeNull();
  });

  it('wipes stores and browser storage before awaiting clearAuthDictionary and keeps storage empty when IDB fails', async () => {
    vi.useFakeTimers();

    const sequence: string[] = [];
    const stopSpy = vi.spyOn(WorkerService.getManager(), 'stop').mockImplementation(() => {
      sequence.push('worker.stop');
    });
    const resetSpy = vi.spyOn(StatePersistenceService, 'resetAllStores');
    vi.mocked(BrowserStorageService.clearAllStorage).mockImplementation(() => {
      sequence.push('clearAllStorage');
      localStorage.clear();
      sessionStorage.clear();
    });
    vi.mocked(AuthRepository.clearAuthDictionary).mockImplementation(async () => {
      sequence.push('clearAuthDictionary');
      expect(useBoundStore.getState().characters).toEqual({});
      expect(localStorage.length).toBe(0);
      expect(sessionStorage.length).toBe(0);
      throw new Error('IDB locked');
    });

    StatePersistenceService.subscribe();
    useBoundStore.getState().updateCharacterStatus('char-pii', {
      ...DEFAULT_OFFLINE_STATUS,
      name: 'Wipe Even On IDB Failure',
    });
    useCharacterConfigStore.getState().setVisibility('char-pii', 'trackMail', false);
    useSettingsStore.getState().setMockMode(true);
    StatePersistenceService.flush();
    sessionStorage.setItem('eve_sso_code_verifier', 'pkce-secret');

    const { result } = renderHook(() => useDataWipe());
    const didWipe = await triggerAndRespond(
      result.current.handleWipeData,
      'Wipe despite IDB failure?',
      true
    );

    act(() => {
      vi.advanceTimersByTime(5000);
    });

    expect(didWipe).toBe(false);
    expect(sequence).toEqual(['worker.stop', 'clearAllStorage', 'clearAuthDictionary']);
    expect(resetSpy).toHaveBeenCalledTimes(1);
    expect(useBoundStore.getState().characters).toEqual({});
    expect(useCharacterConfigStore.getState().configs).toEqual({});
    expect(useSettingsStore.getState().isMockMode).toBe(false);
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    expect(localStorage.getItem('eve-log-store')).toBeNull();

    resetSpy.mockRestore();
    stopSpy.mockRestore();
  });

  it('isolates localStorage and sessionStorage clears and guarantees a clear broadcast even when localStorage is empty', async () => {
    const actual = await vi.importActual<typeof import('../../src/services/BrowserStorageService')>(
      '../../src/services/BrowserStorageService'
    );

    localStorage.clear();
    sessionStorage.setItem('eve_sso_state', 'pending-state');
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');
    const clearSpy = vi.spyOn(Storage.prototype, 'clear');

    actual.BrowserStorageService.clearAllStorage();

    expect(setItemSpy).toHaveBeenCalledTimes(1);
    expect(clearSpy).toHaveBeenCalledTimes(2);
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);

    setItemSpy.mockRestore();
    clearSpy.mockRestore();

    localStorage.setItem('clonebay-storage', '{"state":{}}');
    sessionStorage.setItem('eve_sso_code_verifier', 'must-still-clear');
    const origProtoClear = Storage.prototype.clear;
    const clearProtoSpy = vi
      .spyOn(Storage.prototype, 'clear')
      .mockImplementation(function (this: Storage) {
        if (this === window.localStorage) {
          throw new Error('localStorage blocked');
        }
        origProtoClear.call(this);
      });

    try {
      expect(() => actual.BrowserStorageService.clearAllStorage()).toThrow('localStorage blocked');
      expect(sessionStorage.getItem('eve_sso_code_verifier')).toBeNull();
    } finally {
      clearProtoSpy.mockRestore();
      localStorage.clear();
    }
  });

  it('advances the wipe epoch before clearAuthDictionary settles and leaves it unchanged when cancelled', async () => {
    const epochBeforeCancel = StatePersistenceService.getWipeEpoch();

    const { result } = renderHook(() => useDataWipe());
    await triggerAndRespond(result.current.handleWipeData, 'Cancel wipe?', false);
    expect(StatePersistenceService.getWipeEpoch()).toBe(epochBeforeCancel);

    let epochDuringIdbClear = -1;
    vi.mocked(AuthRepository.clearAuthDictionary).mockImplementationOnce(async () => {
      epochDuringIdbClear = StatePersistenceService.getWipeEpoch();
    });

    await triggerAndRespond(result.current.handleWipeData, 'Confirm wipe?', true);
    expect(epochDuringIdbClear).toBeGreaterThan(epochBeforeCancel);
  });

  it('suppresses log persistence while wipe is in flight and clears active toasts on reset', async () => {
    vi.useFakeTimers();
    vi.mocked(BrowserStorageService.clearAllStorage).mockImplementation(() => {
      localStorage.clear();
      sessionStorage.clear();
    });
    StatePersistenceService.subscribe();
    useToastStore.getState().addToast({ title: 'Pre-wipe toast', duration: 5000 });

    let wipingDuringIdbClear = false;
    vi.mocked(AuthRepository.clearAuthDictionary).mockImplementationOnce(async () => {
      wipingDuringIdbClear = StatePersistenceService.isWipeInProgress();
      useLogStore.getState().addLog({
        id: 'mid-wipe-log',
        timestamp: 1700000000000,
        level: 'info',
        message: 'Worker log during wipe',
        source: 'worker',
      });
    });

    const { result } = renderHook(() => useDataWipe());
    const didWipe = await triggerAndRespond(result.current.handleWipeData, 'Confirm wipe?', true);

    act(() => {
      vi.advanceTimersByTime(5000);
    });

    expect(didWipe).toBe(true);
    expect(wipingDuringIdbClear).toBe(true);
    expect(StatePersistenceService.isWipeInProgress()).toBe(false);
    expect(useToastStore.getState().toasts).toEqual([]);
    expect(localStorage.getItem('eve-log-store')).toBeNull();
  });
});
