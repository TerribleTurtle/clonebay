import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { WorkerService } from '../src/services/WorkerService';
import { WorkerManager } from '../src/workers/WorkerManager';
import { logger } from '../src/utils/logger';

vi.mock('../src/utils/logger', () => ({
  logger: {
    error: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    debug: vi.fn()
  }
}));

class MockWorker extends EventTarget implements Worker {
  onmessage: ((this: Worker, ev: MessageEvent) => unknown) | null = null;
  onmessageerror: ((this: Worker, ev: MessageEvent) => unknown) | null = null;
  onerror: ((this: AbstractWorker, ev: ErrorEvent) => unknown) | null = null;
  
  static latestInstance: MockWorker | null = null;

  constructor() {
    super();
    MockWorker.latestInstance = this;
  }
  
  postMessage = vi.fn();
  terminate = vi.fn();
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  vi.spyOn(Math, 'random').mockReturnValue(0.5);
  MockWorker.latestInstance = null;
});

afterEach(() => {
  WorkerManager.resetForTests();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('WorkerManager', () => {
  it('should restart worker with exponential backoff on crash', () => {
    const manager = WorkerManager.getInstance(() => new MockWorker() as unknown as Worker);
    manager.start();
    
    const worker = MockWorker.latestInstance!;
    
    // Simulate crash
    worker.onerror?.(new ErrorEvent('error'));
    
    expect(logger.error).toHaveBeenCalledWith(expect.stringContaining('WorkerManager: Worker crashed'), expect.any(Object));
    
    // Advance timers by backoff 1 (max 2000 due to jitter)
    vi.advanceTimersByTime(2000);
    
    const worker2 = MockWorker.latestInstance!;
    expect(worker2).not.toBe(worker);
    
    // Crash again
    worker2.onerror?.(new ErrorEvent('error'));
    
    // Advance by backoff 2 (max 3000)
    vi.advanceTimersByTime(3000);
    
    expect(logger.info).toHaveBeenCalledWith(expect.stringContaining('(Attempt 2)'));
  });

  it('should terminate worker and cleanly schedule restart on missed PONG without uncaught macrotask throw', () => {
    const manager = WorkerManager.getInstance(() => new MockWorker() as unknown as Worker);
    manager.start();

    const worker = MockWorker.latestInstance!;

    // Advance time to trigger PING
    vi.advanceTimersByTime(30000);

    // Advance time to trigger PONG timeout: must NOT throw uncaught macrotask exception
    expect(() => {
      vi.advanceTimersByTime(5000);
    }).not.toThrow();

    expect(logger.error).toHaveBeenCalledWith('WorkerManager: Missed PONG, terminating worker');
    expect(worker.terminate).toHaveBeenCalled();

    // Advance past restart backoff to confirm replacement worker boots cleanly
    vi.advanceTimersByTime(2500);
    const restartedWorker = MockWorker.latestInstance!;
    expect(restartedWorker).not.toBe(worker);
  });

  it('should not terminate if PONG is received', () => {
    const manager = WorkerManager.getInstance(() => new MockWorker() as unknown as Worker);
    manager.start();
    
    const worker = MockWorker.latestInstance!;
    
    // Advance time to trigger PING
    vi.advanceTimersByTime(30000);
    
    // Simulate PONG
    worker.onmessage?.(new MessageEvent('message', { data: { type: 'PONG' } }));
    
    // Advance time past timeout
    vi.advanceTimersByTime(5000);
    
    expect(worker.terminate).not.toHaveBeenCalled();
  });

  it('should handle worker boot crashes (initialization failure)', () => {
    const error = new Error('Failed to create worker');
    const failingFactory = vi.fn().mockImplementation(() => {
      throw error;
    });

    const manager = WorkerManager.getInstance(failingFactory);
    
    expect(() => manager.start()).toThrow('Failed to create worker');
    expect(logger.error).toHaveBeenCalledWith('WorkerManager: Failed to initialize worker', error);
  });

  it('notifies WORKER_STOPPED on stop() and restarts active workers cleanly via restartIfRunning()', () => {
    const manager = WorkerManager.getInstance(() => new MockWorker());
    const events: string[] = [];
    manager.subscribe((message) => {
      events.push(message.type);
    });

    // When not running, restartIfRunning emits WORKER_STOPPED without booting a worker
    manager.restartIfRunning();
    expect(MockWorker.latestInstance).toBeNull();
    expect(events).toEqual(['WORKER_STOPPED']);

    manager.start();
    const firstWorker = MockWorker.latestInstance!;
    expect(firstWorker).not.toBeNull();

    manager.restartIfRunning();
    const secondWorker = MockWorker.latestInstance!;
    expect(firstWorker.terminate).toHaveBeenCalledTimes(1);
    expect(secondWorker).not.toBe(firstWorker);
    expect(events).toEqual(['WORKER_STOPPED', 'WORKER_STOPPED']);

    manager.stop();
    expect(secondWorker.terminate).toHaveBeenCalledTimes(1);
    expect(events).toEqual(['WORKER_STOPPED', 'WORKER_STOPPED', 'WORKER_STOPPED']);
  });

  it('validates outbound worker messages with strict Zod union and drops invalid payloads before notifying subscribers', () => {
    const manager = WorkerManager.getInstance(() => new MockWorker());
    const received: unknown[] = [];
    manager.subscribe((message) => {
      received.push(message);
    });

    manager.start();
    const worker = MockWorker.latestInstance!;

    worker.onmessage?.(new MessageEvent('message', { data: { type: 'UNKNOWN_EVENT' } }));
    worker.onmessage?.(new MessageEvent('message', { data: { type: 'PONG', extra: 123 } }));
    worker.onmessage?.(new MessageEvent('message', { data: { type: 'POLL_COMPLETE', timestamp: 'not-a-number' } }));
    worker.onmessage?.(
      new MessageEvent('message', {
        data: {
          type: 'ESI_METRICS_UPDATE',
          payload: { characterId: 'char-bad', skills: 'PurpleInvalidStatus' },
        },
      })
    );
    worker.onmessage?.(
      new MessageEvent('message', {
        data: {
          type: 'AUTH_SYNC',
          payload: { authenticatedIds: ['char-1'], injectedField: true },
        },
      })
    );

    expect(received).toHaveLength(0);
    expect(logger.error).toHaveBeenCalledTimes(5);

    worker.onmessage?.(new MessageEvent('message', { data: { type: 'POLL_COMPLETE', timestamp: 1700000000000 } }));
    expect(received).toEqual([{ type: 'POLL_COMPLETE', timestamp: 1700000000000 }]);
  });

  it('spawns the default ESI Web Worker with { type: "module" } for Vite module worker bundling', () => {
    const originalWorker = global.Worker;
    const ctorCalls: Array<[string | URL, WorkerOptions | undefined]> = [];

    class SpyWorker extends MockWorker {
      constructor(scriptURL: string | URL, options?: WorkerOptions) {
        super();
        ctorCalls.push([scriptURL, options]);
      }
    }

    global.Worker = SpyWorker as unknown as typeof global.Worker;

    try {
      const manager = WorkerManager.getInstance();
      manager.start();

      expect(ctorCalls).toHaveLength(1);
      const [scriptUrl, options] = ctorCalls[0]!;
      expect(String(scriptUrl)).toContain('esiWorker.ts');
      expect(options).toEqual({ type: 'module' });
    } finally {
      global.Worker = originalWorker;
    }
  });

  it('spawns the live WorkerService.getManager() worker with { type: "module" }', () => {
    const originalWorker = global.Worker;
    const ctorCalls: Array<[string | URL, WorkerOptions | undefined]> = [];

    class SpyWorker extends MockWorker {
      constructor(scriptURL: string | URL, options?: WorkerOptions) {
        super();
        ctorCalls.push([scriptURL, options]);
      }
    }

    global.Worker = SpyWorker as unknown as typeof global.Worker;

    try {
      const manager = WorkerService.getManager();
      manager.start();

      expect(ctorCalls).toHaveLength(1);
      const [scriptUrl, options] = ctorCalls[0]!;
      expect(String(scriptUrl)).toContain('esiWorker.ts');
      expect(options).toEqual({ type: 'module' });
    } finally {
      global.Worker = originalWorker;
    }
  });

  it('restarts worker when start(isMockMode) switches mode while already running and catches restartTimeout init failures', () => {
    const manager = WorkerManager.getInstance(() => new MockWorker() as unknown as Worker);
    manager.start(false);
    const liveWorker = MockWorker.latestInstance!;
    expect(liveWorker.postMessage).toHaveBeenCalledWith({ type: 'START_POLLING', isMockMode: false });

    manager.start(true);
    const mockWorker = MockWorker.latestInstance!;
    expect(liveWorker.terminate).toHaveBeenCalledTimes(1);
    expect(mockWorker).not.toBe(liveWorker);
    expect(mockWorker.postMessage).toHaveBeenCalledWith({ type: 'START_POLLING', isMockMode: true });

    WorkerManager.resetForTests();

    // Verify restartTimeout does not throw uncaught macrotask exception if initWorker fails on retry
    let attempt = 0;
    const flakyManager = WorkerManager.getInstance(() => {
      attempt++;
      if (attempt === 2) {
        throw new Error('Transient worker spawn error');
      }
      return new MockWorker() as unknown as Worker;
    });
    flakyManager.start(false);
    MockWorker.latestInstance!.onerror?.(new ErrorEvent('error'));
    expect(() => vi.advanceTimersByTime(2500)).not.toThrow();
    expect(logger.error).toHaveBeenCalledWith('WorkerManager: Failed to initialize worker', expect.any(Error));
  });
});
