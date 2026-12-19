import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useEsiWorkerManager } from '../../src/hooks/useEsiWorkerManager';
import { WorkerManager } from '../../src/workers/WorkerManager';
import { useBoundStore } from '../../src/store/useBoundStore';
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
  });

  afterEach(() => {
    vi.useRealTimers();
    useBoundStore.setState({ characters: {}, lastPolled: null });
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
    let capturedHandler: ((event: MessageEvent) => void) | undefined;
    const mockSubscribe = vi.fn((handler: (event: MessageEvent) => void) => {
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
      capturedHandler?.(new MessageEvent('message', {
        data: { type: 'AUTH_SYNC', payload: { authenticatedIds: ['char-other'] } }
      }));
      vi.advanceTimersByTime(100);
    });

    const updated = useBoundStore.getState().characters['char-orphan'];
    expect(updated?.authExpired).toBe(true);
    expect(updated?.skills).toBe('Offline');
  });

  it('maps structures ESI_DATA_UPDATE to structureStatus while preserving cached structures array on error', () => {
    let capturedHandler: ((event: MessageEvent) => void) | undefined;
    const mockSubscribe = vi.fn((handler: (event: MessageEvent) => void) => {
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
      capturedHandler?.(new MessageEvent('message', {
        data: {
          type: 'ESI_DATA_UPDATE',
          payload: { characterId: 'char-dir', dataType: 'structures', status: 'Red', data: null }
        }
      }));
      vi.advanceTimersByTime(100);
    });

    const updated = useBoundStore.getState().characters['char-dir'];
    expect(updated?.structureStatus).toBe('Red');
    expect(updated?.structures).toEqual([cachedStructure]);
  });

  it('cancels armed 50ms pendingUpdates batch timer on WORKER_STOPPED so wiped or deleted pilots are not resurrected', () => {
    let capturedHandler: ((event: MessageEvent) => void) | undefined;
    const mockSubscribe = vi.fn((handler: (event: MessageEvent) => void) => {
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
      capturedHandler?.(
        new MessageEvent('message', {
          data: {
            type: 'ESI_METRICS_UPDATE',
            payload: { characterId: 'char-deleted', name: 'Ghost Pilot', skills: 'Green', authExpired: false },
          },
        })
      );
      vi.advanceTimersByTime(20);
      capturedHandler?.(new MessageEvent('message', { data: { type: 'WORKER_STOPPED' } }));
      vi.advanceTimersByTime(100);
    });

    expect(useBoundStore.getState().characters['char-deleted']).toBeUndefined();
  });

  it('drops malformed worker messages failing strict Zod schema validation without mutating store state', () => {
    let capturedHandler: ((event: MessageEvent) => void) | undefined;
    const mockSubscribe = vi.fn((handler: (event: MessageEvent) => void) => {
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
      capturedHandler?.(
        new MessageEvent('message', {
          data: {
            type: 'ESI_METRICS_UPDATE',
            payload: { characterId: 'char-bad', skills: 'PurpleInvalidStatus' },
          },
        })
      );
      capturedHandler?.(
        new MessageEvent('message', {
          data: {
            type: 'AUTH_SYNC',
            payload: { authenticatedIds: ['char-1'], injectedField: true },
          },
        })
      );
      vi.advanceTimersByTime(100);
    });

    expect(useBoundStore.getState().characters['char-bad']).toBeUndefined();
  });
});

