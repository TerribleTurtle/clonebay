import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { logger } from '../../src/utils/logger';
import { useLogStore } from '../../src/store/useLogStore';

describe('logger', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let mockPostMessage: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let originalPostMessage: any;

  beforeEach(() => {
    mockPostMessage = vi.fn();
    originalPostMessage = global.postMessage;
    (global as Record<string, unknown>)['postMessage'] = mockPostMessage;
    
    vi.spyOn(console, 'info').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    
    useLogStore.setState({ logs: [] });
  });

  afterEach(() => {
    (global as Record<string, unknown>)['postMessage'] = originalPostMessage;
    vi.restoreAllMocks();
  });

  it('should format log and add to store in main thread', () => {
    logger.info('Test message', { foo: 'bar' });
    
    const logs = useLogStore.getState().logs;
    expect(logs).toHaveLength(1);
    expect(logs[0]).toEqual(expect.objectContaining({
      level: 'info',
      message: 'Test message',
      source: 'main',
      data: { foo: 'bar' }
    }));
  });

  it('should handle uncloneable object fallback', () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const obj: any = Symbol('test');
    
    logger.info('Test uncloneable', obj);
    
    const logs = useLogStore.getState().logs;
    expect(logs).toHaveLength(1);
    expect(logs[0]).toEqual(expect.objectContaining({
      data: '[Uncloneable Object]'
    }));
  });

  it('should use postMessage in worker context', () => {
    // Temporarily hide document to simulate worker
    const originalDocument = global.document;
    delete (global as Record<string, unknown>)['document'];

    logger.error('Worker error', new Error('test error'));

    expect(mockPostMessage).toHaveBeenCalledWith({
      type: 'WORKER_LOG',
      payload: expect.objectContaining({
        level: 'error',
        message: 'Worker error',
        source: 'worker',
        data: expect.objectContaining({
          name: 'Error',
          message: 'test error'
        })
      })
    });

    // Restore document
    (global as Record<string, unknown>)['document'] = originalDocument;
  });

  it('redacts Bearer headers, JWTs, OAuth query params, and sensitive token keys without mutating caller objects', () => {
    const fakeJwt = 'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJDSEFSQUNURVI6RVZFOjEyMyJ9.signature_bytes';
    const callerPayload = {
      accessToken: 'raw-access-secret-123',
      refresh_token: 'raw-refresh-secret-456',
      nested: {
        Authorization: 'Bearer top-secret-bearer-token',
        safeField: 'keep-me',
      },
    };

    logger.error(
      `Auth failed for Bearer inline-bearer-999 with token ${fakeJwt} at /auth/callback?code=oauth_code_abc&refresh_token=query_ref_xyz`,
      callerPayload
    );

    // Caller object must never be mutated
    expect(callerPayload.accessToken).toBe('raw-access-secret-123');
    expect(callerPayload.nested.Authorization).toBe('Bearer top-secret-bearer-token');

    const entry = useLogStore.getState().logs[0]!;
    expect(entry.message).not.toContain('inline-bearer-999');
    expect(entry.message).not.toContain(fakeJwt);
    expect(entry.message).not.toContain('oauth_code_abc');
    expect(entry.message).not.toContain('query_ref_xyz');
    expect(entry.message).toContain('Bearer [REDACTED]');

    const serializedData = JSON.stringify(entry.data);
    expect(serializedData).not.toContain('raw-access-secret-123');
    expect(serializedData).not.toContain('raw-refresh-secret-456');
    expect(serializedData).not.toContain('top-secret-bearer-token');
    expect(serializedData).toContain('keep-me');
  });

  it('suppresses native console.* output in production while keeping redacted store logs', () => {
    vi.stubEnv('NODE_ENV', 'production');
    try {
      logger.info('Prod info Bearer secret_prod_tok');
      logger.warn('Prod warn');
      logger.error('Prod error');

      expect(console.info).not.toHaveBeenCalled();
      expect(console.warn).not.toHaveBeenCalled();
      expect(console.error).not.toHaveBeenCalled();
      expect(useLogStore.getState().logs).toHaveLength(3);
      expect(useLogStore.getState().logs[2]?.message).not.toContain('secret_prod_tok');
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('redacts narrow sensitive keys (code_challenge, oauth_state, cookie, set-cookie, x-api-key, password)', () => {
    const payload = {
      code_challenge: 'challenge-secret-1',
      oauth_state: 'state-secret-2',
      Cookie: 'session=cookie-secret-3',
      'Set-Cookie': 'sid=setcookie-secret-4',
      'X-API-Key': 'apikey-secret-5',
      password: 'password-secret-6',
      characterName: 'Safe Pilot',
    };

    logger.warn(
      'OAuth url ?code_challenge=query-challenge-7&oauth_state=query-state-8',
      payload
    );

    const entry = useLogStore.getState().logs[0]!;
    expect(entry.message).not.toContain('query-challenge-7');
    expect(entry.message).not.toContain('query-state-8');

    const serializedData = JSON.stringify(entry.data);
    expect(serializedData).not.toContain('challenge-secret-1');
    expect(serializedData).not.toContain('state-secret-2');
    expect(serializedData).not.toContain('cookie-secret-3');
    expect(serializedData).not.toContain('setcookie-secret-4');
    expect(serializedData).not.toContain('apikey-secret-5');
    expect(serializedData).not.toContain('password-secret-6');
    expect(serializedData).toContain('Safe Pilot');
  });

  it('provides non-persisting, redacted, prod-gated logger.devWarn()', () => {
    logger.devWarn('Dev warn Bearer secret_dev_tok', { password: 'hidden-password', ok: true });

    expect(useLogStore.getState().logs).toHaveLength(0);
    expect(mockPostMessage).not.toHaveBeenCalled();
    expect(console.warn).toHaveBeenCalledTimes(1);
    const [, loggedMsg, loggedData] = vi.mocked(console.warn).mock.calls[0]!;
    expect(String(loggedMsg)).not.toContain('secret_dev_tok');
    expect(JSON.stringify(loggedData)).not.toContain('hidden-password');
    expect(JSON.stringify(loggedData)).toContain('"ok":true');

    vi.mocked(console.warn).mockClear();
    vi.stubEnv('NODE_ENV', 'production');
    try {
      logger.devWarn('Must be silent in prod', { cookie: 'secret' });
      expect(console.warn).not.toHaveBeenCalled();
      expect(useLogStore.getState().logs).toHaveLength(0);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});

