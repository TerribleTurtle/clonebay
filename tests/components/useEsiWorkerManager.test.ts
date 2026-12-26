import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useEsiWorkerManager } from '../../src/hooks/useEsiWorkerManager';
import { WorkerManager, type WorkerMessageHandler } from '../../src/workers/WorkerManager';
import { useBoundStore } from '../../src/store/useBoundStore';
import { useLogStore } from '../../src/store/useLogStore';
import { useSettingsStore } from '../../src/store/useSettingsStore';
import { StatePersistenceService } from '../../src/services/StatePersistenceService';
import { DEFAULT_OFFLINE_STATUS } from '../../src/store/slices/types';
import { EsiCorporationStructureSchema } from '../../src/schemas/esi/corporation';
import mockCorporationStructuresRaw from '../fixtures/mockCorporationStructures.json';

vi.mock('../../src/workers/WorkerManager', () => ({
  WorkerManager: {
    getInstance: vi.fn()
  }
}));

describe('useEsiWorkerManager', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    useBoundStore.setState({ characters: {}, lastPolled: null });
    useLogStore.setState({ logs: [] });
  });

  afterEach(() => {
    vi.useRealTimers();
    StatePersistenceService.cleanup();
    localStorage.clear();
    useSettingsStore.getState().resetToDefaults();
    useBoundStore.setState({ characters: {}, lastPolled: null });
    useLogStore.setState({ logs: [] });
  });

  it('initializes worker and subscribes', () => {
    const mockSubscribe = vi.fn();
    const mockStart = vi.fn();
    const mockStop = vi.fn();
    // @ts-expect-error Mocking for test
    vi.mocked(WorkerManager.getInstance).mockReturnValue({
      subscribe: mockSubscribe,
      start: mockStart,
      stop: mockStop
    });

    const { unmount } = renderHook(() => useEsiWorkerManager());
    
    expect(WorkerManager.getInstance).toHaveBeenCalledWith(expect.any(Function));
    expect(mockSubscribe).toHaveBeenCalledWith(expect.any(Function));
    expect(mockStart).toHaveBeenCalledWith(false);

    unmount();
    expect(mockStop).toHaveBeenCalledTimes(1);
  });

  it('marks cached characters missing from AUTH_SYNC as authExpired and Offline', () => {
    let capturedHandler: WorkerMessageHandler | undefined;
    const mockSubscribe = vi.fn((handler: WorkerMessageHandler) => {
      capturedHandler = handler;
      return vi.fn();
    });
    // @ts-expect-error Mocking for test
    vi.mocked(WorkerManager.getInstance).mockReturnValue({
      subscribe: mockSubscribe,
      start: vi.fn(),
      stop: vi.fn()
    });

    useBoundStore.getState().updateCharacterStatus('char-orphan', {
      ...DEFAULT_OFFLINE_STATUS,
      name: 'Orphan Pilot',
      skills: 'Green',
    });

    renderHook(() => useEsiWorkerManager());

    act(() => {
      capturedHandler?.({
        type: 'AUTH_SYNC',
        payload: { authenticatedIds: ['char-other'] }
      });
      vi.advanceTimersByTime(100);
    });

    const updated = useBoundStore.getState().characters['char-orphan'];
    expect(updated?.authExpired).toBe(true);
    expect(updated?.skills).toBe('Offline');
  });

  it('seeds missing IndexedDB pilots from AUTH_SYNC characters metadata immediately without clobbering existing pilots', () => {
    let capturedHandler: WorkerMessageHandler | undefined;
    const mockSubscribe = vi.fn((handler: WorkerMessageHandler) => {
      capturedHandler = handler;
      return vi.fn();
    });
    // @ts-expect-error Mocking for test
    vi.mocked(WorkerManager.getInstance).mockReturnValue({
      subscribe: mockSubscribe,
      start: vi.fn(),
      stop: vi.fn(),
    });

    useBoundStore.getState().updateCharacterStatus('char-existing', {
      ...DEFAULT_OFFLINE_STATUS,
      name: 'Existing Main',
      isk: 500_000_000,
      skills: 'Green',
    });

    renderHook(() => useEsiWorkerManager());

    act(() => {
      capturedHandler?.({
        type: 'AUTH_SYNC',
        payload: {
          authenticatedIds: ['char-existing', 'char-new'],
          characters: [
            { characterId: 'char-existing', characterName: 'Existing Main' },
            {
              characterId: 'char-new',
              characterName: 'Fresh Alt',
              scopes: ['esi-skills.read_skillqueue.v1'],
            },
          ],
        },
      });
      vi.advanceTimersByTime(100);
    });

    expect(useBoundStore.getState().characters['char-existing']?.isk).toBe(500_000_000);
    expect(useBoundStore.getState().characters['char-new']).toMatchObject({
      name: 'Fresh Alt',
      grantedScopes: ['esi-skills.read_skillqueue.v1'],
    });
  });

  it('maps structures ESI_DATA_UPDATE to structureStatus while preserving cached structures array on error', () => {
    let capturedHandler: WorkerMessageHandler | undefined;
    const mockSubscribe = vi.fn((handler: WorkerMessageHandler) => {
      capturedHandler = handler;
      return vi.fn();
    });
    // @ts-expect-error Mocking for test
    vi.mocked(WorkerManager.getInstance).mockReturnValue({
      subscribe: mockSubscribe,
      start: vi.fn(),
      stop: vi.fn()
    });

    const cachedStructure = { ...EsiCorporationStructureSchema.parse(mockCorporationStructuresRaw[0]) };
    useBoundStore.getState().updateCharacterStatus('char-dir', {
      ...DEFAULT_OFFLINE_STATUS,
      name: 'Director Pilot',
      structureStatus: 'Green',
      structures: [cachedStructure],
    });

    renderHook(() => useEsiWorkerManager());

    act(() => {
      capturedHandler?.({
        type: 'ESI_DATA_UPDATE',
        payload: { characterId: 'char-dir', dataType: 'structures', status: 'Red', data: null }
      });
      vi.advanceTimersByTime(100);
    });

    const updated = useBoundStore.getState().characters['char-dir'];
    expect(updated?.structureStatus).toBe('Red');
    expect(updated?.structures).toEqual([cachedStructure]);
  });

  it('cancels armed 50ms pendingUpdates batch timer on WORKER_STOPPED so wiped or deleted pilots are not resurrected', () => {
    let capturedHandler: WorkerMessageHandler | undefined;
    const mockSubscribe = vi.fn((handler: WorkerMessageHandler) => {
      capturedHandler = handler;
      return vi.fn();
    });
    // @ts-expect-error Mocking for test
    vi.mocked(WorkerManager.getInstance).mockReturnValue({
      subscribe: mockSubscribe,
      start: vi.fn(),
      stop: vi.fn(),
    });

    renderHook(() => useEsiWorkerManager());

    act(() => {
      capturedHandler?.({
        type: 'ESI_METRICS_UPDATE',
        payload: { characterId: 'char-deleted', name: 'Ghost Pilot', skills: 'Green', authExpired: false },
      });
      vi.advanceTimersByTime(20);
      capturedHandler?.({ type: 'WORKER_STOPPED' });
      vi.advanceTimersByTime(100);
    });

    expect(useBoundStore.getState().characters['char-deleted']).toBeUndefined();
  });

  it('dispatches typed ESI_METRICS_UPDATE, POLL_COMPLETE, and WORKER_LOG messages directly without re-parsing MessageEvent', () => {
    let capturedHandler: WorkerMessageHandler | undefined;
    const mockSubscribe = vi.fn((handler: WorkerMessageHandler) => {
      capturedHandler = handler;
      return vi.fn();
    });
    // @ts-expect-error Mocking for test
    vi.mocked(WorkerManager.getInstance).mockReturnValue({
      subscribe: mockSubscribe,
      start: vi.fn(),
      stop: vi.fn(),
    });

    renderHook(() => useEsiWorkerManager());

    act(() => {
      capturedHandler?.({
        type: 'ESI_METRICS_UPDATE',
        payload: { characterId: 'char-ok', name: 'Typed Pilot', skills: 'Green' },
      });
      capturedHandler?.({ type: 'POLL_COMPLETE', timestamp: 1700000001234 });
      capturedHandler?.({
        type: 'WORKER_LOG',
        payload: {
          id: 'wlog-1',
          timestamp: 1700000001234,
          level: 'info',
          message: 'Worker cycle finished',
          source: 'worker',
        },
      });
      vi.advanceTimersByTime(100);
    });

    expect(useBoundStore.getState().characters['char-ok']?.name).toBe('Typed Pilot');
    expect(useBoundStore.getState().characters['char-ok']?.skills).toBe('Green');
    expect(useBoundStore.getState().lastPolled).toBe(1700000001234);
    expect(useLogStore.getState().logs).toHaveLength(1);
    expect(useLogStore.getState().logs[0]?.id).toBe('wlog-1');
  });

  it('forwards countdown timestamps (activeSkillFinishAt, queueFinishAt, piTimers, indyTimers) from ESI_DATA_UPDATE', () => {
    let capturedHandler: WorkerMessageHandler | undefined;
    const mockSubscribe = vi.fn((handler: WorkerMessageHandler) => {
      capturedHandler = handler;
      return vi.fn();
    });
    // @ts-expect-error Mocking for test
    vi.mocked(WorkerManager.getInstance).mockReturnValue({
      subscribe: mockSubscribe,
      start: vi.fn(),
      stop: vi.fn(),
    });

    renderHook(() => useEsiWorkerManager());

    act(() => {
      capturedHandler?.({
        type: 'ESI_DATA_UPDATE',
        payload: {
          characterId: 'char-timers',
          dataType: 'skills',
          status: 'Green',
          skillsContext: {
            activeSkill: 'Caldari Cruiser',
            timeRemaining: 3600000,
            queue: ['Caldari Cruiser'],
            activeSkillFinishAt: 1700003600000,
            queueFinishAt: 1700500000000,
          },
        },
      });
      capturedHandler?.({
        type: 'ESI_DATA_UPDATE',
        payload: {
          characterId: 'char-timers',
          dataType: 'pi',
          status: 'Yellow',
          piTimers: [
            {
              planetId: 40000001,
              planetName: 'Jita I',
              systemName: 'Jita',
              expiresAt: 1700007200000,
              status: 'Yellow',
            },
          ],
        },
      });
      capturedHandler?.({
        type: 'ESI_DATA_UPDATE',
        payload: {
          characterId: 'char-timers',
          dataType: 'industry',
          status: 'Green',
          indyTimers: [
            {
              jobId: 77,
              activityId: 9,
              blueprintName: 'Reaction Formula',
              runs: 2,
              endAt: 1700010800000,
              jobStatus: 'active',
              status: 'Green',
            },
          ],
        },
      });
      vi.advanceTimersByTime(100);
    });

    const char = useBoundStore.getState().characters['char-timers'];
    expect(char?.activeSkillFinishAt).toBe(1700003600000);
    expect(char?.queueFinishAt).toBe(1700500000000);
    expect(char?.piTimers).toHaveLength(1);
    expect(char?.indyTimers).toHaveLength(1);

    // Clearing stale skill timers on empty/paused skill queue (Red) while preserving cached PI/Indy timers across Offline polls
    act(() => {
      capturedHandler?.({
        type: 'ESI_DATA_UPDATE',
        payload: {
          characterId: 'char-timers',
          dataType: 'skills',
          status: 'Red',
          skillsContext: {
            activeSkill: 'None',
            timeRemaining: 0,
            queue: ['Skill Queue is Empty'],
          },
        },
      });
      capturedHandler?.({
        type: 'ESI_DATA_UPDATE',
        payload: { characterId: 'char-timers', dataType: 'pi', status: 'Offline' },
      });
      capturedHandler?.({
        type: 'ESI_DATA_UPDATE',
        payload: { characterId: 'char-timers', dataType: 'industry', status: 'Offline', data: null },
      });
      vi.advanceTimersByTime(100);
    });

    const afterOffline = useBoundStore.getState().characters['char-timers'];
    expect(afterOffline?.activeSkillFinishAt).toBeUndefined();
    expect(afterOffline?.queueFinishAt).toBeUndefined();
    expect(afterOffline?.pi).toBe('Offline');
    expect(afterOffline?.industry).toBe('Offline');
    expect(afterOffline?.piTimers).toHaveLength(1);
    expect(afterOffline?.indyTimers).toHaveLength(1);
  });

  it('clears stale cached isk on worker metrics Red error so main-thread wallet status fails loudly', () => {
    let capturedHandler: WorkerMessageHandler | undefined;
    const mockSubscribe = vi.fn((handler: WorkerMessageHandler) => {
      capturedHandler = handler;
      return vi.fn();
    });
    // @ts-expect-error Mocking for test
    vi.mocked(WorkerManager.getInstance).mockReturnValue({
      subscribe: mockSubscribe,
      start: vi.fn(),
      stop: vi.fn(),
    });

    useBoundStore.getState().updateCharacterStatus('char-err', {
      ...DEFAULT_OFFLINE_STATUS,
      name: 'Funded Pilot',
      isk: 900_000_000,
      walletStatus: 'Green',
    });

    renderHook(() => useEsiWorkerManager());

    act(() => {
      capturedHandler?.({
        type: 'ESI_METRICS_UPDATE',
        payload: {
          characterId: 'char-err',
          isk: undefined,
          walletStatus: 'Red',
          locationStatus: 'Red',
          mailStatus: 'Red',
          cloneStatus: 'Red',
        },
      });
      vi.advanceTimersByTime(100);
    });

    const failed = useBoundStore.getState().characters['char-err'];
    expect(failed?.isk).toBeUndefined();
    expect(failed?.walletStatus).toBe('Red');
  });

  it('stops worker, clears in-memory characters without clobbering live storage, and restarts worker when isMockMode toggles', () => {
    const mockStart = vi.fn();
    const mockStop = vi.fn();
    const mockSubscribe = vi.fn(() => vi.fn());
    // @ts-expect-error Mocking for test
    vi.mocked(WorkerManager.getInstance).mockReturnValue({
      subscribe: mockSubscribe,
      start: mockStart,
      stop: mockStop,
    });

    localStorage.clear();
    StatePersistenceService.subscribe();
    useBoundStore.getState().updateCharacterStatus('2112345678', {
      ...DEFAULT_OFFLINE_STATUS,
      name: 'Live Main',
    });
    StatePersistenceService.flush();
    const savedLive = localStorage.getItem('clonebay-storage');

    renderHook(() => useEsiWorkerManager());
    expect(mockStart).toHaveBeenLastCalledWith(false);

    // Switch into Mock Mode
    act(() => {
      useSettingsStore.getState().setMockMode(true);
    });
    expect(mockStop).toHaveBeenCalledTimes(1);
    expect(mockStart).toHaveBeenLastCalledWith(true);
    expect(useBoundStore.getState().characters).toEqual({});
    expect(localStorage.getItem('clonebay-storage')).toBe(savedLive);

    // Populate mock pilot in memory, then exit Mock Mode -> live fleet restored in-place
    act(() => {
      useBoundStore.getState().updateCharacterStatus('90000001', {
        ...DEFAULT_OFFLINE_STATUS,
        name: 'Omega Green',
      });
      useSettingsStore.getState().setMockMode(false);
    });
    expect(mockStop).toHaveBeenCalledTimes(2);
    expect(mockStart).toHaveBeenLastCalledWith(false);
    expect(Object.keys(useBoundStore.getState().characters)).toEqual(['2112345678']);
    expect(useBoundStore.getState().characters['2112345678']?.name).toBe('Live Main');
  });
});

