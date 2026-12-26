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

  it('trims and validates NEXT_PUBLIC_EVE_CALLBACK_URL for https or localhost/127.0.0.1 http only', () => {
    const trimmedHttps = EnvSchema.safeParse({
      NEXT_PUBLIC_EVE_CLIENT_ID: 'client-123',
      NEXT_PUBLIC_EVE_CALLBACK_URL: '  https://clonebay.terribleturtles.dev/auth/callback  ',
    });
    expect(trimmedHttps.success).toBe(true);
    if (trimmedHttps.success) {
      expect(trimmedHttps.data.NEXT_PUBLIC_EVE_CALLBACK_URL).toBe(
        'https://clonebay.terribleturtles.dev/auth/callback'
      );
    }

    const localhostHttp = EnvSchema.safeParse({
      NEXT_PUBLIC_EVE_CLIENT_ID: 'client-123',
      NEXT_PUBLIC_EVE_CALLBACK_URL: 'http://localhost:3006/auth/callback',
    });
    expect(localhostHttp.success).toBe(true);

    const loopbackHttp = EnvSchema.safeParse({
      NEXT_PUBLIC_EVE_CLIENT_ID: 'client-123',
      NEXT_PUBLIC_EVE_CALLBACK_URL: 'http://127.0.0.1:3006/auth/callback',
    });
    expect(loopbackHttp.success).toBe(true);

    const blankCallback = EnvSchema.safeParse({
      NEXT_PUBLIC_EVE_CLIENT_ID: 'client-123',
      NEXT_PUBLIC_EVE_CALLBACK_URL: '   ',
    });
    expect(blankCallback.success).toBe(true);
    if (blankCallback.success) {
      expect(blankCallback.data.NEXT_PUBLIC_EVE_CALLBACK_URL).toBeUndefined();
    }

    for (const invalidUrl of [
      'http://evil.example.com/auth/callback',
      'http://localhost.evil.com/auth/callback',
      'http://127.0.0.1.evil.com/auth/callback',
      'javascript:alert(1)',
      'https://user:pass@clonebay.terribleturtles.dev/auth/callback',
      'not-a-valid-url',
    ]) {
      expect(
        EnvSchema.safeParse({
          NEXT_PUBLIC_EVE_CLIENT_ID: 'client-123',
          NEXT_PUBLIC_EVE_CALLBACK_URL: invalidUrl,
        }).success
      ).toBe(false);
    }
  });
});
