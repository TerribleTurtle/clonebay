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
});

