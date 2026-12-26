/* eslint-disable max-lines */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { handleWorkerMessage, resetExpiredTokensForTests } from '../../src/workers/pollingLoop';
import { get } from 'idb-keyval';
import { server } from '../setup';
import { http, HttpResponse } from 'msw';
import { resetGlobalPauseForTests } from '../../src/services/esi/esiClient';
import { DEFAULT_OFFLINE_STATUS } from '../../src/store/slices/types';
import { logger } from '../../src/utils/logger';
import type { WorkerContext } from '../../src/workers/types';
import type { Mock } from 'vitest';

vi.mock('idb-keyval', () => ({
  get: vi.fn(),
  set: vi.fn(),
  update: vi.fn(),
  keys: vi.fn(async () => []),
  del: vi.fn(),
}));

const EXPECTED_EXPIRED_PAYLOAD = { characterId: '12345', ...DEFAULT_OFFLINE_STATUS, authExpired: true };
const singlePilotDict = (accessToken: string, refreshToken: string) => ({
  '12345': { accessToken, refreshToken, characterName: 'Test Char' },
});

describe('pollingLoop', () => {
  let mockWorkerContext: WorkerContext;
  let mockPostMessage: Mock<(msg: unknown) => void>;
  let mockSetTimeout: Mock<(cb: TimerHandler, ms: number) => number>;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(Date.UTC(2026, 5, 13, 10, 0, 0)));
    mockPostMessage = vi.fn();
    mockSetTimeout = vi.fn((fn: TimerHandler, ms: number) => {
      if (typeof fn === 'function') setTimeout(fn, ms);
      return 0;
    });
    mockWorkerContext = {
      postMessage: mockPostMessage,
      setTimeout: mockSetTimeout,
      clearTimeout: vi.fn((_id: number) => { clearTimeout(_id); }),
    };
    vi.mocked(get).mockResolvedValue(singlePilotDict('token', 'ref'));
    resetGlobalPauseForTests();
    resetExpiredTokensForTests();
  });

  afterEach(async () => {
    await handleWorkerMessage(new MessageEvent('message', { data: { type: 'STOP_POLLING' } }), mockWorkerContext);
    vi.useRealTimers();
  });

  const startPollingAndSettle = async (isMockMode = false) => {
    await handleWorkerMessage(new MessageEvent('message', { data: { type: 'START_POLLING', isMockMode } }), mockWorkerContext);
    await vi.advanceTimersByTimeAsync(100);
  };

  const expectMetricsUpdate = (partialPayload: Record<string, unknown>) => {
    expect(mockPostMessage).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'ESI_METRICS_UPDATE', payload: expect.objectContaining(partialPayload) })
    );
  };

  const getMetricsPayloads = (): Array<Record<string, unknown>> =>
    mockPostMessage.mock.calls.flatMap(([msg]) =>
      typeof msg === 'object' && msg !== null && 'type' in msg && msg.type === 'ESI_METRICS_UPDATE' && 'payload' in msg && typeof msg.payload === 'object' && msg.payload !== null
        ? [Object.fromEntries(Object.entries(msg.payload))]
        : []
    );

  const mockStagedAuthDict = (getDict: () => Record<string, { accessToken: string; refreshToken: string; characterName: string }>) => {
    let readsRemaining = -1;
    let pendingMutation: (() => void) | null = null;
    vi.mocked(get).mockImplementation(async (key: unknown) => {
      if (key !== 'eve_auth_tokens') return undefined;
      if (readsRemaining > 0 && --readsRemaining === 0) pendingMutation?.();
      return { ...getDict() };
    });
    return (afterReads: number, mutate: () => void) => {
      readsRemaining = afterReads;
      pendingMutation = mutate;
    };
  };

  it('halts polling between 11:00 and 11:15 UTC for Daily Downtime', async () => {
    vi.setSystemTime(new Date(Date.UTC(2026, 5, 13, 11, 5, 0)));
    server.use(http.get('https://esi.evetech.net/*', () => HttpResponse.json({}, { status: 200 })));

    await startPollingAndSettle(false);
    expectMetricsUpdate({ characterId: '12345', skills: 'Offline' });
  });

  it('respects X-Esi-Error-Limit-Remain pauses', async () => {
    server.use(http.get('https://esi.evetech.net/*', () => HttpResponse.json({}, { status: 400, headers: { 'X-Esi-Error-Limit-Remain': '5' } })));

    await startPollingAndSettle(false);
    expectMetricsUpdate({ characterId: '12345' });
  });

  it('emits AUTH_SYNC with empty authenticatedIds and logs info (not warn) when IndexedDB has no tokens', async () => {
    const warnSpy = vi.spyOn(logger, 'warn');
    const infoSpy = vi.spyOn(logger, 'info');
    try {
      vi.mocked(get).mockResolvedValueOnce(undefined);
      await startPollingAndSettle(false);
      expect(mockPostMessage).toHaveBeenCalledWith({ type: 'AUTH_SYNC', payload: { authenticatedIds: [] } });
      expect(warnSpy).not.toHaveBeenCalled();
      expect(infoSpy).toHaveBeenCalledWith('ESI Worker: No auth tokens found in indexedDB.');
    } finally {
      warnSpy.mockRestore();
      infoSpy.mockRestore();
    }
  });

  it('emits AUTH_SYNC with characters metadata (characterId, characterName, scopes) when IndexedDB has pilots', async () => {
    vi.mocked(get).mockResolvedValue({
      '12345': {
        accessToken: 'tok-1',
        refreshToken: 'ref-1',
        characterName: 'Alpha Main',
        scopes: ['esi-skills.read_skillqueue.v1'],
      },
    });
    server.use(http.get('https://esi.evetech.net/*', () => HttpResponse.json([], { status: 200 })));

    await startPollingAndSettle(false);

    expect(mockPostMessage).toHaveBeenCalledWith({
      type: 'AUTH_SYNC',
      payload: {
        authenticatedIds: ['12345'],
        characters: [
          {
            characterId: '12345',
            characterName: 'Alpha Main',
            scopes: ['esi-skills.read_skillqueue.v1'],
          },
        ],
      },
    });
  });

  const mockIdbAuthEntry = (getTokens: () => { accessToken: string; refreshToken: string }) => {
    mockStagedAuthDict(() => singlePilotDict(getTokens().accessToken, getTokens().refreshToken));
  };

  const installRevokedRefreshHandlers = (validAccessToken: string, onOAuthAttempt?: () => void) => {
    let esiCalls = 0;
    server.use(
      http.get('https://esi.evetech.net/*', ({ request }) => {
        esiCalls++;
        return request.headers.get('Authorization') === `Bearer ${validAccessToken}`
          ? HttpResponse.json([], { status: 200 })
          : HttpResponse.json({ error: 'unauthorized' }, { status: 401 });
      }),
      http.post('https://login.eveonline.com/v2/oauth/token', () => {
        onOAuthAttempt?.();
        return HttpResponse.json({ error: 'invalid_grant', error_description: 'Token revoked' }, { status: 400 });
      })
    );
    return () => esiCalls;
  };

  it('skips AUTH_SYNC emission when running in Mock Mode', async () => {
    await startPollingAndSettle(true);
    const authSyncCalls = mockPostMessage.mock.calls.filter(([msg]) => typeof msg === 'object' && msg !== null && 'type' in msg && msg.type === 'AUTH_SYNC');
    expect(authSyncCalls).toHaveLength(0);
    expect(mockPostMessage).toHaveBeenCalledWith(expect.objectContaining({ type: 'POLL_COMPLETE' }));
  });

  it('short-circuits expired refreshToken and recovers automatically once refreshToken rotates in IndexedDB', async () => {
    const getEsiCalls = installRevokedRefreshHandlers('fresh-access');
    let currentTokens = { accessToken: 'expired-access', refreshToken: 'expired-refresh-1' };
    mockIdbAuthEntry(() => currentTokens);

    await startPollingAndSettle(false);

    const expectedExpiredUpdate = { type: 'ESI_METRICS_UPDATE', payload: EXPECTED_EXPIRED_PAYLOAD };
    expect(mockPostMessage).toHaveBeenCalledWith(expectedExpiredUpdate);

    const callsAfterFirstPoll = getEsiCalls();
    expect(callsAfterFirstPoll).toBeGreaterThan(0);
    mockPostMessage.mockClear();

    // Poll 2 (60s later): still has expired-refresh-1 -> short-circuits with zero network calls
    await vi.advanceTimersByTimeAsync(60_000);
    expect(getEsiCalls()).toBe(callsAfterFirstPoll);
    expect(mockPostMessage).toHaveBeenCalledWith(expectedExpiredUpdate);
    mockPostMessage.mockClear();

    // Poll 3 (60s later): adopts rotated-refresh-2 and clears authExpired
    currentTokens = { accessToken: 'fresh-access', refreshToken: 'rotated-refresh-2' };
    await vi.advanceTimersByTimeAsync(60_000);
    expect(getEsiCalls()).toBeGreaterThan(callsAfterFirstPoll);
    expectMetricsUpdate({ characterId: '12345', authExpired: false });
  });

  it('recovers without blacklisting when refreshToken rotates in IndexedDB mid-poll', async () => {
    let currentTokens = { accessToken: 'stale-access', refreshToken: 'stale-refresh' };
    const scheduleDictMutation = mockStagedAuthDict(() =>
      singlePilotDict(currentTokens.accessToken, currentTokens.refreshToken)
    );

    let rotatedMidPoll = false;
    const getEsiCalls = installRevokedRefreshHandlers('tab2-fresh-access', () => {
      if (!rotatedMidPoll) {
        rotatedMidPoll = true;
        scheduleDictMutation(2, () => {
          currentTokens = { accessToken: 'tab2-fresh-access', refreshToken: 'tab2-fresh-refresh' };
        });
      }
    });

    await startPollingAndSettle(false);
    expect(getMetricsPayloads().filter((p) => p['authExpired'] === true)).toHaveLength(0);
    expectMetricsUpdate({ characterId: '12345', authExpired: false });

    // Prove 'stale-refresh' was never blacklisted in expiredRefreshTokens
    mockPostMessage.mockClear();
    const callsAfterPoll1 = getEsiCalls();
    currentTokens = { accessToken: 'tab2-fresh-access', refreshToken: 'stale-refresh' };
    await vi.advanceTimersByTimeAsync(60_000);
    expect(getEsiCalls()).toBeGreaterThan(callsAfterPoll1);
    expect(getMetricsPayloads().filter((p) => p['authExpired'] === true)).toHaveLength(0);
    expectMetricsUpdate({ characterId: '12345', authExpired: false });
  });

  it('suppresses ESI_METRICS_UPDATE(authExpired: true) when pilot is deleted from IDB during in-flight refresh failure or retry', async () => {
    let authDictState: Record<string, { accessToken: string; refreshToken: string; characterName: string }> =
      singlePilotDict('stale-access', 'stale-refresh');
    const scheduleDictMutation = mockStagedAuthDict(() => authDictState);
    const transitions: Array<() => void> = [
      () => { authDictState = {}; },
      () => scheduleDictMutation(2, () => { authDictState = singlePilotDict('rotated-bad', 'rotated-bad-ref'); }),
      () => scheduleDictMutation(2, () => { authDictState = {}; }),
    ];

    let oauthAttempt = 0;
    installRevokedRefreshHandlers('never-valid', () => {
      transitions[oauthAttempt++]?.();
    });

    await startPollingAndSettle(false);
    expect(getMetricsPayloads()).toHaveLength(0);

    authDictState = singlePilotDict('stale-access-2', 'stale-refresh-2');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(getMetricsPayloads()).toHaveLength(0);

    // Poll 3: pilot has valid 200 OK bearer token and is deleted mid-HTTP-fetch before metrics emit
    authDictState = singlePilotDict('never-valid', 'valid-ref');
    server.use(http.get('https://esi.evetech.net/*', () => {
      authDictState = {};
      return HttpResponse.json([], { status: 200 });
    }));
    await vi.advanceTimersByTimeAsync(60_000);
    expect(getMetricsPayloads()).toHaveLength(0);
  });

  it('avoids false authExpired flicker on mid-poll rotation and emits Offline payload without telemetry keys on confirmed expiry', async () => {
    let currentTokens = { accessToken: 'stale-access', refreshToken: 'stale-refresh' };
    const scheduleDictMutation = mockStagedAuthDict(() => singlePilotDict(currentTokens.accessToken, currentTokens.refreshToken));

    let rotatedMidPoll = false;
    installRevokedRefreshHandlers('tab2-fresh-access', () => {
      if (!rotatedMidPoll) {
        rotatedMidPoll = true;
        scheduleDictMutation(2, () => {
          currentTokens = { accessToken: 'tab2-fresh-access', refreshToken: 'tab2-fresh-refresh' };
        });
      }
    });

    await startPollingAndSettle(false);
    expect(getMetricsPayloads().filter((p) => p['authExpired'] === true)).toHaveLength(0);
    expect(getMetricsPayloads().some((p) => p['authExpired'] === false)).toBe(true);

    mockPostMessage.mockClear();
    currentTokens = { accessToken: 'revoked-access', refreshToken: 'revoked-refresh' };
    await vi.advanceTimersByTimeAsync(60_000);

    expect(getMetricsPayloads()).toEqual([EXPECTED_EXPIRED_PAYLOAD]);
  });

  it('rejects malformed inbound worker messages via strict discriminated-union Zod schema', async () => {
    await handleWorkerMessage(
      new MessageEvent('message', { data: { type: 'PING', unexpected: true } }),
      mockWorkerContext
    );
    await handleWorkerMessage(
      new MessageEvent('message', { data: { type: 'START_POLLING', isMockMode: 'invalid' } }),
      mockWorkerContext
    );
    await handleWorkerMessage(
      new MessageEvent('message', { data: { type: 'BOGUS_COMMAND' } }),
      mockWorkerContext
    );

    expect(mockPostMessage).not.toHaveBeenCalledWith({ type: 'PONG' });
    expect(mockSetTimeout).not.toHaveBeenCalled();
  });

  it('guards pollLoop with a monotonic generation counter across mid-flight STOP_POLLING -> START_POLLING', async () => {
    let releaseFirstAuthRead!: (val: Record<string, { accessToken: string; refreshToken: string; characterName: string }>) => void;
    const firstAuthGate = new Promise<Record<string, { accessToken: string; refreshToken: string; characterName: string }>>((resolve) => {
      releaseFirstAuthRead = resolve;
    });

    let authReads = 0;
    vi.mocked(get).mockImplementation(async (key: unknown) => {
      if (key !== 'eve_auth_tokens') return undefined;
      authReads++;
      if (authReads === 1) {
        return firstAuthGate;
      }
      return singlePilotDict('gen2-token', 'gen2-ref');
    });

    server.use(http.get('https://esi.evetech.net/*', () => HttpResponse.json([], { status: 200 })));

    // Start generation 1 (blocks on firstAuthGate)
    await handleWorkerMessage(
      new MessageEvent('message', { data: { type: 'START_POLLING', isMockMode: false } }),
      mockWorkerContext
    );

    // Stop generation 1 mid-flight and immediately start generation 2 in Mock Mode
    await handleWorkerMessage(
      new MessageEvent('message', { data: { type: 'STOP_POLLING' } }),
      mockWorkerContext
    );
    await handleWorkerMessage(
      new MessageEvent('message', { data: { type: 'START_POLLING', isMockMode: true } }),
      mockWorkerContext
    );
    await vi.advanceTimersByTimeAsync(50);

    const timeoutsAfterGen2 = mockSetTimeout.mock.calls.length;
    expect(timeoutsAfterGen2).toBe(1);
    mockPostMessage.mockClear();

    // Release stale generation 1: must emit ZERO stale AUTH_SYNC / ESI_METRICS_UPDATE / POLL_COMPLETE and arm ZERO extra timers
    releaseFirstAuthRead(singlePilotDict('stale-gen1-token', 'stale-gen1-ref'));
    await vi.advanceTimersByTimeAsync(50);

    const staleEmissions = mockPostMessage.mock.calls.filter(
      ([msg]) =>
        typeof msg === 'object' &&
        msg !== null &&
        'type' in msg &&
        (msg.type === 'AUTH_SYNC' || msg.type === 'ESI_METRICS_UPDATE' || msg.type === 'POLL_COMPLETE')
    );
    expect(staleEmissions).toHaveLength(0);
    expect(mockSetTimeout.mock.calls.length).toBe(timeoutsAfterGen2);
  });

  it('imports zodCspConfig on line 1 of src/workers/esiWorker.ts before any schema or worker module', () => {
    const workerSource = readFileSync(path.join(process.cwd(), 'src', 'workers', 'esiWorker.ts'), 'utf8');
    const firstNonEmptyLine = workerSource
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line.length > 0);

    expect(firstNonEmptyLine).toBe('import "../lib/zodCspConfig";');
  });
});
