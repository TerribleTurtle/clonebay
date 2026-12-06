/* eslint-disable max-lines */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { buildEsiAuthUrl, ESI_SCOPES } from '../src/auth/esiAuth';
import { refreshAccessToken } from '../src/auth/AuthService';
import { addOrUpdateCharacter, clearAuthDictionary, getAuthDictionary, removeCharacter } from '../src/auth/AuthRepository';
import { OAuthExpiredError } from '../src/errors/AuthErrors';
import { logger } from '../src/utils/logger';
import mockOauth from './fixtures/mockOauth.json';

describe('esiAuth', () => {
  describe('buildEsiAuthUrl', () => {
    it('should generate a valid ESI OAuth URL with exact required scope parameters', () => {
      const redirectUri = 'https://clonebay.terribleturtles.dev/auth/callback';
      const clientId = 'test-client-id';
      const state = 'test-state';
      const codeChallenge = 'test-challenge';

      const url = buildEsiAuthUrl(redirectUri, clientId, state, codeChallenge);
      const parsedUrl = new URL(url);

      expect(parsedUrl.origin).toBe('https://login.eveonline.com');
      expect(parsedUrl.pathname).toBe('/v2/oauth/authorize');

      const params = parsedUrl.searchParams;
      expect(params.get('response_type')).toBe('code');
      expect(params.get('redirect_uri')).toBe(redirectUri);
      expect(params.get('client_id')).toBe(clientId);
      expect(params.get('state')).toBe(state);
      expect(params.get('code_challenge')).toBe(codeChallenge);
      expect(params.get('code_challenge_method')).toBe('S256');

      // The URL scope parameters must be exactly the joined ESI_SCOPES
      const expectedScopes = ESI_SCOPES.join(' ');
      expect(params.get('scope')).toBe(expectedScopes);

      // Verify some critical scopes are actually present in the ESI_SCOPES
      expect(expectedScopes).toContain('esi-skills.read_skillqueue.v1');
      expect(expectedScopes).toContain('esi-wallet.read_character_wallet.v1');
      expect(expectedScopes).toContain('esi-industry.read_character_jobs.v1');
    });
  });

  describe('refreshAccessToken', () => {
    beforeEach(async () => {
      vi.clearAllMocks();
      vi.resetModules();
      vi.stubEnv('NEXT_PUBLIC_EVE_CLIENT_ID', 'test-client-id');
      global.fetch = vi.fn();
      await clearAuthDictionary();
    });

    afterEach(async () => {
      vi.unstubAllEnvs();
      await clearAuthDictionary();
    });

    function assertIsError(value: unknown): asserts value is Error {
      expect(value).toBeInstanceOf(Error);
      if (!(value instanceof Error)) {
        throw new Error('Expected Error instance');
      }
    }

    it('throws error when no auth data is found for character', async () => {
      await expect(refreshAccessToken('char-1')).rejects.toThrow('No auth data found for character char-1');
    });



    it('throws error on network failure', async () => {
      await addOrUpdateCharacter('char-1', { accessToken: 'old-access', refreshToken: 'old-refresh', characterName: 'Char 1' });
      vi.mocked(global.fetch).mockRejectedValueOnce(new Error('Network error'));

      await expect(refreshAccessToken('char-1')).rejects.toThrow('Network error refreshing access token for character char-1: Error: Network error');
    });

    it('throws OAuthExpiredError on 400 invalid_grant response', async () => {
      await addOrUpdateCharacter('char-1', { accessToken: 'old-access', refreshToken: 'old-refresh', characterName: 'Char 1' });
      const errorPayload = { error: 'invalid_grant', error_description: 'Invalid refresh token' };
      vi.mocked(global.fetch).mockResolvedValueOnce(
        new Response(JSON.stringify(errorPayload), { status: 400 })
      );

      const err = await refreshAccessToken('char-1').catch((e: unknown) => e);
      expect(err).toBeInstanceOf(OAuthExpiredError);
      assertIsError(err);
      expect(err.message).toBe('ESI OAuth Refresh failed with status 400');
    });

    it('never classifies bare 403 HTML or unverified 400 responses as OAuthExpiredError', async () => {
      await addOrUpdateCharacter('char-1', { accessToken: 'old-access', refreshToken: 'old-refresh', characterName: 'Char 1' });
      vi.mocked(global.fetch).mockResolvedValueOnce(
        new Response('<html><body>Cloudflare WAF 403 Forbidden</body></html>', { status: 403 })
      );

      const err403 = await refreshAccessToken('char-1').catch((e: unknown) => e);
      assertIsError(err403);
      expect(err403).not.toBeInstanceOf(OAuthExpiredError);
      expect(err403.message).toBe('ESI OAuth Refresh failed with status 403');

      vi.mocked(global.fetch).mockResolvedValueOnce(
        new Response('<html>400 Bad Gateway Proxy</html>', { status: 400 })
      );

      const errBare400 = await refreshAccessToken('char-1').catch((e: unknown) => e);
      assertIsError(errBare400);
      expect(errBare400).not.toBeInstanceOf(OAuthExpiredError);
      expect(errBare400.message).toBe('ESI OAuth Refresh failed with status 400');
    });

    it('throws non-OAuthExpiredError on transient 500 response', async () => {
      await addOrUpdateCharacter('char-1', { accessToken: 'old-access', refreshToken: 'old-refresh', characterName: 'Char 1' });
      vi.mocked(global.fetch).mockResolvedValueOnce(new Response(null, { status: 500 }));

      const err = await refreshAccessToken('char-1').catch((e: unknown) => e);
      assertIsError(err);
      expect(err).not.toBeInstanceOf(OAuthExpiredError);
      expect(err.message).toBe('ESI OAuth Refresh failed with status 500');
    });

    it('reuses already-rotated access token without double-refreshing when failedAccessToken is stale', async () => {
      await addOrUpdateCharacter('char-1', { accessToken: 'fresh-access', refreshToken: 'fresh-refresh', characterName: 'Char 1' });

      const token = await refreshAccessToken('char-1', 'stale-access');

      expect(token).toBe('fresh-access');
      expect(global.fetch).not.toHaveBeenCalled();
    });

    it('deduplicates concurrent refresh calls into a single token endpoint request', async () => {
      await addOrUpdateCharacter('char-1', { accessToken: 'old-access', refreshToken: 'old-refresh', characterName: 'Char 1' });
      vi.mocked(global.fetch).mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ...mockOauth,
            access_token: 'new-access-token',
            refresh_token: 'new-refresh-token',
          }),
          { status: 200 }
        )
      );

      const [tokenA, tokenB] = await Promise.all([
        refreshAccessToken('char-1', 'old-access'),
        refreshAccessToken('char-1', 'old-access'),
      ]);

      expect(tokenA).toBe('new-access-token');
      expect(tokenB).toBe('new-access-token');
      expect(global.fetch).toHaveBeenCalledTimes(1);
    });

    it('returns new access token and updates auth on success', async () => {
      await addOrUpdateCharacter('char-1', { accessToken: 'old-access', refreshToken: 'old-refresh', characterName: 'Char 1' });
      vi.mocked(global.fetch).mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            ...mockOauth,
            access_token: 'new-access-token',
            refresh_token: 'new-refresh-token',
          }),
          { status: 200 }
        )
      );

      const token = await refreshAccessToken('char-1');
      
      expect(token).toBe('new-access-token');
      
      const dict = await getAuthDictionary();
      expect(dict['char-1']).toEqual({
        accessToken: 'new-access-token',
        refreshToken: 'new-refresh-token',
        characterName: 'Char 1'
      });
    });

    it('coordinates multi-tab refresh via navigator.locks and clears the 15s timeout in finally', async () => {
      await addOrUpdateCharacter('char-1', {
        accessToken: 'old-access',
        refreshToken: 'old-refresh',
        characterName: 'Char 1',
      });

      const requestedLocks: string[] = [];
      const requestedSignals: Array<AbortSignal | undefined> = [];
      const originalLocks = navigator.locks;
      Object.defineProperty(navigator, 'locks', {
        configurable: true,
        value: {
          request: async (
            name: string,
            optionsOrCallback: LockOptions | (() => Promise<unknown>),
            maybeCallback?: () => Promise<unknown>
          ) => {
            requestedLocks.push(name);
            const callback =
              typeof optionsOrCallback === 'function' ? optionsOrCallback : maybeCallback;
            if (typeof optionsOrCallback !== 'function') {
              requestedSignals.push(optionsOrCallback.signal);
            }
            // Simulate another tab rotating IDB just before we acquire the lock
            await addOrUpdateCharacter('char-1', {
              accessToken: 'lock-rotated-access',
              refreshToken: 'lock-rotated-refresh',
              characterName: 'Char 1',
            });
            if (!callback) {
              throw new Error('Missing lock callback');
            }
            return callback();
          },
        },
      });

      const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout');

      try {
        const token = await refreshAccessToken('char-1', 'old-access');
        expect(token).toBe('lock-rotated-access');
        expect(requestedLocks).toHaveLength(1);
        expect(requestedLocks[0]).toContain('char-1');
        expect(requestedSignals).toHaveLength(1);
        expect(requestedSignals[0]).toBeInstanceOf(AbortSignal);
        expect(global.fetch).not.toHaveBeenCalled();
        expect(clearTimeoutSpy).toHaveBeenCalledTimes(1);
      } finally {
        Object.defineProperty(navigator, 'locks', {
          configurable: true,
          value: originalLocks,
        });
        clearTimeoutSpy.mockRestore();
      }
    });

    it('recovers from cross-tab 400 invalid_grant by adopting rotated credentials from IndexedDB', async () => {
      await addOrUpdateCharacter('char-1', {
        accessToken: 'old-access',
        refreshToken: 'old-refresh',
        characterName: 'Char 1',
      });

      // Case 1: Tab A rotates both accessToken and refreshToken while Tab B gets 400 invalid_grant
      vi.mocked(global.fetch).mockImplementationOnce(async () => {
        await addOrUpdateCharacter('char-1', {
          accessToken: 'tab-a-access',
          refreshToken: 'tab-a-refresh',
          characterName: 'Char 1',
        });
        return new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 400 });
      });

      const recovered = await refreshAccessToken('char-1', 'old-access');
      expect(recovered).toBe('tab-a-access');

      // Case 2: IDB holds a rotated refreshToken while accessToken matches the failed token -> retries once with rotated refreshToken
      await addOrUpdateCharacter('char-1', {
        accessToken: 'stale-access',
        refreshToken: 'old-refresh-2',
        characterName: 'Char 1',
      });

      vi.mocked(global.fetch)
        .mockImplementationOnce(async () => {
          await addOrUpdateCharacter('char-1', {
            accessToken: 'stale-access',
            refreshToken: 'rotated-refresh-2',
            characterName: 'Char 1',
          });
          return new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 400 });
        })
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              ...mockOauth,
              access_token: 'retried-fresh-access',
              refresh_token: 'retried-fresh-refresh',
            }),
            { status: 200 }
          )
        );

      const retried = await refreshAccessToken('char-1', 'stale-access');
      expect(retried).toBe('retried-fresh-access');
      expect((await getAuthDictionary())['char-1']?.refreshToken).toBe('retried-fresh-refresh');
    });

    it('prevents resurrecting a pilot removed mid-flight during refreshAccessToken', async () => {
      await addOrUpdateCharacter('char-1', {
        accessToken: 'old-access',
        refreshToken: 'old-refresh',
        characterName: 'Char 1',
      });

      let resolveFetch!: (res: Response) => void;
      vi.mocked(global.fetch).mockReturnValueOnce(
        new Promise<Response>((resolve) => {
          resolveFetch = resolve;
        })
      );

      const pendingRefresh = refreshAccessToken('char-1', 'old-access');

      // Allow refreshAccessToken to read IDB and enter fetchNewToken
      await new Promise((r) => setTimeout(r, 10));
      await removeCharacter('char-1');

      resolveFetch(
        new Response(
          JSON.stringify({
            ...mockOauth,
            access_token: 'zombie-access',
            refresh_token: 'zombie-refresh',
          }),
          { status: 200 }
        )
      );

      await expect(pendingRefresh).rejects.toBeInstanceOf(OAuthExpiredError);
      expect((await getAuthDictionary())['char-1']).toBeUndefined();
    });

    function installRefreshTimeoutTrigger() {
      const originalSetTimeout = globalThis.setTimeout;
      let fireRefreshTimeout: (() => void) | undefined;
      const customSetTimeout: typeof setTimeout = Object.assign(
        (handler: TimerHandler, timeout?: number, ...args: unknown[]) => {
          if (timeout === 15000 && typeof handler === 'function') {
            fireRefreshTimeout = () => {
              handler(...args);
            };
          }
          return originalSetTimeout(handler, timeout, ...args);
        },
        originalSetTimeout
      );
      const setTimeoutSpy = vi
        .spyOn(globalThis, 'setTimeout')
        .mockImplementation(customSetTimeout);
      return {
        originalSetTimeout,
        trigger: () => fireRefreshTimeout,
        restore: () => setTimeoutSpy.mockRestore(),
      };
    }

    it('aborts navigator.locks and fetchNewToken on 15s timeout and refuses late IDB writes', async () => {
      await addOrUpdateCharacter('char-1', {
        accessToken: 'old-access',
        refreshToken: 'old-refresh',
        characterName: 'Char 1',
      });

      const timeoutCtl = installRefreshTimeoutTrigger();

      let lockSignal: AbortSignal | undefined;
      let fetchSignal: AbortSignal | undefined;
      let resolveLateFetch!: (res: Response) => void;
      let notifyFetchStarted!: () => void;
      const fetchStarted = new Promise<void>((resolve) => {
        notifyFetchStarted = resolve;
      });

      const originalLocks = navigator.locks;
      Object.defineProperty(navigator, 'locks', {
        configurable: true,
        value: {
          request: async (
            _name: string,
            optionsOrCallback: LockOptions | (() => Promise<unknown>),
            maybeCallback?: () => Promise<unknown>
          ) => {
            if (typeof optionsOrCallback !== 'function') {
              lockSignal = optionsOrCallback.signal;
            }
            const cb =
              typeof optionsOrCallback === 'function' ? optionsOrCallback : maybeCallback;
            if (!cb) {
              throw new Error('Missing lock callback');
            }
            return cb();
          },
        },
      });

      vi.mocked(global.fetch).mockImplementationOnce((_input, init) => {
        fetchSignal = init?.signal ?? undefined;
        notifyFetchStarted();
        return new Promise<Response>((resolve) => {
          resolveLateFetch = resolve;
        });
      });

      try {
        const pending = refreshAccessToken('char-1', 'old-access');
        await fetchStarted;
        expect(lockSignal).toBeInstanceOf(AbortSignal);
        expect(fetchSignal).toBeInstanceOf(AbortSignal);
        expect(fetchSignal?.aborted).toBe(false);

        const fireTimeout = timeoutCtl.trigger();
        expect(fireTimeout).toBeDefined();
        fireTimeout?.();

        await expect(pending).rejects.toThrow('Refresh token request timed out');
        expect(lockSignal?.aborted).toBe(true);
        expect(fetchSignal?.aborted).toBe(true);

        // Even if a late response resolves after abort, IDB must NOT be overwritten
        resolveLateFetch(
          new Response(
            JSON.stringify({
              ...mockOauth,
              access_token: 'late-aborted-access',
              refresh_token: 'late-aborted-refresh',
            }),
            { status: 200 }
          )
        );
        await new Promise((r) => timeoutCtl.originalSetTimeout(r, 20));

        expect((await getAuthDictionary())['char-1']).toEqual({
          accessToken: 'old-access',
          refreshToken: 'old-refresh',
          characterName: 'Char 1',
        });
      } finally {
        Object.defineProperty(navigator, 'locks', {
          configurable: true,
          value: originalLocks,
        });
        timeoutCtl.restore();
      }
    });

    it('releases queued navigator.locks waiter on timeout without invoking executeRefresh', async () => {
      await addOrUpdateCharacter('char-1', {
        accessToken: 'old-access',
        refreshToken: 'old-refresh',
        characterName: 'Char 1',
      });

      const timeoutCtl = installRefreshTimeoutTrigger();

      let grantQueuedLock!: () => void;
      const originalLocks = navigator.locks;
      Object.defineProperty(navigator, 'locks', {
        configurable: true,
        value: {
          request: async (
            _name: string,
            optionsOrCallback: LockOptions | (() => Promise<unknown>),
            maybeCallback?: () => Promise<unknown>
          ) => {
            const cb =
              typeof optionsOrCallback === 'function' ? optionsOrCallback : maybeCallback;
            await new Promise<void>((resolve) => {
              grantQueuedLock = resolve;
            });
            if (!cb) {
              throw new Error('Missing lock callback');
            }
            return cb();
          },
        },
      });

      try {
        const pending = refreshAccessToken('char-1', 'old-access');
        const fireTimeout = timeoutCtl.trigger();
        expect(fireTimeout).toBeDefined();
        fireTimeout?.();

        await expect(pending).rejects.toThrow('Refresh token request timed out');

        // Granting lock late after abort must never call fetch or overwrite IDB
        grantQueuedLock();
        await new Promise((r) => timeoutCtl.originalSetTimeout(r, 20));
        expect(global.fetch).not.toHaveBeenCalled();
      } finally {
        Object.defineProperty(navigator, 'locks', {
          configurable: true,
          value: originalLocks,
        });
        timeoutCtl.restore();
      }
    });

    it('enforces refresh-token CAS in persistRefreshedTokens when IDB rotates mid-flight', async () => {
      await addOrUpdateCharacter('char-1', {
        accessToken: 'old-access',
        refreshToken: 'old-refresh',
        characterName: 'Char 1',
      });

      vi.mocked(global.fetch).mockImplementationOnce(async () => {
        // Simulate concurrent callback writing fresher credentials while fetchNewToken is in flight
        await addOrUpdateCharacter('char-1', {
          accessToken: 'callback-fresh-access',
          refreshToken: 'callback-fresh-refresh',
          characterName: 'Char 1',
        });
        return new Response(
          JSON.stringify({
            ...mockOauth,
            access_token: 'stale-flight-access',
            refresh_token: 'stale-flight-refresh',
          }),
          { status: 200 }
        );
      });

      const token = await refreshAccessToken('char-1', 'old-access');
      expect(token).toBe('callback-fresh-access');
      expect((await getAuthDictionary())['char-1']).toEqual({
        accessToken: 'callback-fresh-access',
        refreshToken: 'callback-fresh-refresh',
        characterName: 'Char 1',
      });
    });

    it('recovers from cross-tab 401 invalid_token and logs warn when strict error schema fails', async () => {
      await addOrUpdateCharacter('char-1', {
        accessToken: 'old-access',
        refreshToken: 'old-refresh',
        characterName: 'Char 1',
      });

      // Part 1: 401 invalid_token adopts rotated credentials from IDB
      vi.mocked(global.fetch).mockImplementationOnce(async () => {
        await addOrUpdateCharacter('char-1', {
          accessToken: 'tab-a-401-access',
          refreshToken: 'tab-a-401-refresh',
          characterName: 'Char 1',
        });
        return new Response(
          JSON.stringify({ error: 'invalid_token', error_description: 'Token rotated' }),
          { status: 401 }
        );
      });

      const recovered = await refreshAccessToken('char-1', 'old-access');
      expect(recovered).toBe('tab-a-401-access');

      // Part 2: 401 with rotated refreshToken but still-stale accessToken retries once
      await addOrUpdateCharacter('char-1', {
        accessToken: 'stale-401-access',
        refreshToken: 'old-401-refresh',
        characterName: 'Char 1',
      });

      vi.mocked(global.fetch)
        .mockImplementationOnce(async () => {
          await addOrUpdateCharacter('char-1', {
            accessToken: 'stale-401-access',
            refreshToken: 'rotated-401-refresh',
            characterName: 'Char 1',
          });
          return new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 401 });
        })
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              ...mockOauth,
              access_token: 'retried-401-access',
              refresh_token: 'retried-401-refresh',
            }),
            { status: 200 }
          )
        );

      const retried = await refreshAccessToken('char-1', 'stale-401-access');
      expect(retried).toBe('retried-401-access');

      // Part 3: Unmodeled key in OAuth JSON error body logs loud logger.warn
      const warnSpy = vi.spyOn(logger, 'warn');
      try {
        vi.mocked(global.fetch).mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              error: 'invalid_grant',
              unexpected_ccp_diagnostic: 'strict- violation',
            }),
            { status: 400 }
          )
        );

        const strictErr: unknown = await refreshAccessToken('char-1').catch((e: unknown) => e);
        expect(strictErr).toBeInstanceOf(Error);
        expect(strictErr).not.toBeInstanceOf(OAuthExpiredError);
        expect(warnSpy).toHaveBeenCalledWith(
          expect.stringContaining('OAuth error response'),
          expect.anything()
        );
      } finally {
        warnSpy.mockRestore();
      }
    });
  });
});



