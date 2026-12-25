import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { useLogStore } from '../../src/store/useLogStore';

describe('useLogStore', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-13T10:00:00Z'));
    useLogStore.getState().clearLogs();
  });

  afterEach(() => {
    vi.useRealTimers();
  });


  it('adds logs and respects MAX_LOGS', () => {
    expect(useLogStore.getState().logs.length).toBe(0);

    useLogStore.getState().addLog({
      id: '1',
      timestamp: Date.now(),
      level: 'info',
      message: 'test log',
      source: 'main'
    });

    expect(useLogStore.getState().logs.length).toBe(1);
    expect(useLogStore.getState().logs[0]?.message).toBe('test log');

    // Add 100 more logs
    for (let i = 0; i < 100; i++) {
      useLogStore.getState().addLog({
        id: `id-${i}`,
        timestamp: Date.now(),
        level: 'info',
        message: `log ${i}`,
        source: 'main'
      });
    }

    // Should not exceed 100
    expect(useLogStore.getState().logs.length).toBe(100);
    expect(useLogStore.getState().logs[0]?.message).toBe('log 99');
  });

  it('scrubs logs referencing numeric character IDs, object keys, and optional characterName without false prefix matches', () => {
    const ts = Date.now();
    useLogStore.getState().addLog({
      id: 'num-id',
      timestamp: ts,
      level: 'warn',
      message: 'Numeric payload',
      source: 'worker',
      data: { characterId: 2112345678 },
    });
    useLogStore.getState().addLog({
      id: 'obj-key',
      timestamp: ts,
      level: 'info',
      message: 'Map keyed by character ID',
      source: 'main',
      data: { pilots: { '2112345678': { status: 'Red' } } },
    });
    useLogStore.getState().addLog({
      id: 'char-name-msg',
      timestamp: ts,
      level: 'error',
      message: 'Token refresh failed for pilot one in Jita',
      source: 'worker',
    });
    useLogStore.getState().addLog({
      id: 'char-name-data',
      timestamp: ts,
      level: 'info',
      message: 'Sync event',
      source: 'main',
      data: { pilot: 'Pilot One' },
    });
    useLogStore.getState().addLog({
      id: 'keep-prefix-id',
      timestamp: ts,
      level: 'info',
      message: 'Prefix numeric sibling',
      source: 'worker',
      data: { characterId: 21123456789 },
    });
    useLogStore.getState().addLog({
      id: 'keep-prefix-name',
      timestamp: ts,
      level: 'info',
      message: 'Pilot OneTwo is healthy',
      source: 'worker',
    });

    useLogStore.getState().scrubCharacterLogs('2112345678', 'Pilot One');

    const remainingIds = useLogStore.getState().logs.map((entry) => entry.id);
    expect(remainingIds).toEqual(['keep-prefix-name', 'keep-prefix-id']);
  });
});
