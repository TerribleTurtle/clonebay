import { describe, it, expect, vi, afterEach } from 'vitest';
import { EnvSchema, ENV } from '../../src/config/env';

describe('EnvSchema & ENV', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('parses required NEXT_PUBLIC_EVE_CLIENT_ID and optional NEXT_PUBLIC_EVE_CALLBACK_URL', () => {
    expect(ENV.NEXT_PUBLIC_EVE_CLIENT_ID).toBe('test-client-id');

    const withCallback = EnvSchema.safeParse({
      NEXT_PUBLIC_EVE_CLIENT_ID: 'client-123',
      NEXT_PUBLIC_EVE_CALLBACK_URL: 'https://clonebay.pages.dev/auth/callback',
    });
    expect(withCallback.success).toBe(true);

    const withoutCallback = EnvSchema.safeParse({
      NEXT_PUBLIC_EVE_CLIENT_ID: 'client-123',
    });
    expect(withoutCallback.success).toBe(true);
  });

  it('rejects empty NEXT_PUBLIC_EVE_CLIENT_ID and unknown keys in strict mode', () => {
    expect(
      EnvSchema.safeParse({
        NEXT_PUBLIC_EVE_CLIENT_ID: '',
      }).success
    ).toBe(false);

    expect(
      EnvSchema.safeParse({
        NEXT_PUBLIC_EVE_CLIENT_ID: 'client-123',
        EVE_CLIENT_SECRET: 'banned-secret',
      }).success
    ).toBe(false);
  });

  it('throws loudly when imported without NEXT_PUBLIC_EVE_CLIENT_ID', async () => {
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_EVE_CLIENT_ID', '');

    await expect(import('../../src/config/env')).rejects.toThrow(/Environment validation failed/);
  });
});
