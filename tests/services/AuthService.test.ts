// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AuthService } from '../../src/services/AuthService';
import { StatePersistenceService } from '../../src/services/StatePersistenceService';
import { exchangeCodeForToken } from '../../src/services/esi/ssoClient';
import { addOrUpdateCharacter, clearAuthDictionary, getAuthDictionary } from '../../src/auth/AuthRepository';
import {
  CORE_CHORES_SCOPES,
  CORP_DIRECTOR_SCOPES,
  INTEL_COMMS_SCOPES,
} from '../../src/config/scopePacks';
import { CsrfError, SessionDataError, SsoError } from '../../src/errors/AuthErrors';
import { useBoundStore } from '../../src/store/useBoundStore';
import { DEFAULT_OFFLINE_STATUS } from '../../src/store/slices/types';

vi.mock('../../src/services/esi/ssoClient', () => ({
  exchangeCodeForToken: vi.fn(),
}));

describe('AuthService', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    sessionStorage.clear();
    await clearAuthDictionary();
    useBoundStore.getState().clearAll();
    vi.stubEnv('NEXT_PUBLIC_EVE_CLIENT_ID', 'test-client-id');
    window.history.replaceState(null, '', '/auth/callback?code=secret-code&state=expected-state');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('rejects missing PKCE session state before inspecting ?error or ?error_description and scrubs URL', async () => {
    window.history.replaceState(
      null,
      '',
      '/auth/callback?error=access_denied&error_description=Injected+Phishing+Prompt'
    );

    const err = await AuthService.handleCallback(
      null,
      null,
      'access_denied',
      'Injected Phishing Prompt'
    ).catch((e: unknown) => e);

    expect(err).toBeInstanceOf(SessionDataError);
    expect(err instanceof Error ? err.message : '').not.toContain('Injected Phishing Prompt');
    expect(err instanceof Error ? err.message : '').not.toContain('access_denied');
    expect(window.location.pathname).toBe('/auth/callback');
    expect(window.location.search).toBe('');
  });

  it('rejects mismatched PKCE state with CsrfError before inspecting ?error or ?error_description and scrubs URL', async () => {
    sessionStorage.setItem('oauth_state', 'expected-state');
    sessionStorage.setItem('code_verifier', 'expected-verifier');
    window.history.replaceState(
      null,
      '',
      '/auth/callback?state=attacker-state&error=access_denied&error_description=Spoofed+Error'
    );

    const err = await AuthService.handleCallback(
      null,
      'attacker-state',
      'access_denied',
      'Spoofed Error'
    ).catch((e: unknown) => e);

    expect(err).toBeInstanceOf(CsrfError);
    expect(err instanceof Error ? err.message : '').not.toContain('Spoofed Error');
    expect(window.location.search).toBe('');
    expect(sessionStorage.getItem('oauth_state')).toBeNull();
    expect(sessionStorage.getItem('code_verifier')).toBeNull();
  });

  it('surfaces SsoError for ?error and ?error_description once PKCE state matches savedState', async () => {
    sessionStorage.setItem('oauth_state', 'expected-state');
    sessionStorage.setItem('code_verifier', 'expected-verifier');
    window.history.replaceState(
      null,
      '',
      '/auth/callback?state=expected-state&error=access_denied&error_description=User+cancelled'
    );

    await expect(
      AuthService.handleCallback(null, 'expected-state', 'access_denied', 'User cancelled')
    ).rejects.toThrow(SsoError);
    expect(window.location.search).toBe('');
    expect(sessionStorage.getItem('oauth_state')).toBeNull();
    expect(sessionStorage.getItem('code_verifier')).toBeNull();
  });

  it('scrubs callback query parameters via history.replaceState and stores tokens on valid callback', async () => {
    sessionStorage.setItem('oauth_state', 'expected-state');
    sessionStorage.setItem('code_verifier', 'expected-verifier');
    useBoundStore.getState().updateCharacterStatus('2112345678', {
      ...DEFAULT_OFFLINE_STATUS,
      name: 'Pilot One',
      authExpired: true,
    });

    vi.mocked(exchangeCodeForToken).mockResolvedValueOnce({
      accessToken: 'fresh-access',
      refreshToken: 'fresh-refresh',
      expiresIn: 1199,
      characterId: '2112345678',
      characterName: 'Pilot One',
    });

    await AuthService.handleCallback('secret-code', 'expected-state', null, null);

    expect(window.location.pathname).toBe('/auth/callback');
    expect(window.location.search).toBe('');
    expect((await getAuthDictionary())['2112345678']).toEqual({
      accessToken: 'fresh-access',
      refreshToken: 'fresh-refresh',
      characterName: 'Pilot One',
    });
    expect(useBoundStore.getState().characters['2112345678']?.authExpired).toBe(false);
    expect(sessionStorage.getItem('oauth_state')).toBeNull();
    expect(sessionStorage.getItem('code_verifier')).toBeNull();
  });

  it('aborts token persistence if a data wipe occurs while exchangeCodeForToken is in flight', async () => {
    sessionStorage.setItem('oauth_state', 'expected-state');
    sessionStorage.setItem('code_verifier', 'expected-verifier');

    vi.mocked(exchangeCodeForToken).mockImplementationOnce(async () => {
      StatePersistenceService.resetAllStores();
      return {
        accessToken: 'wiped-access',
        refreshToken: 'wiped-refresh',
        expiresIn: 1199,
        characterId: '2112345678',
        characterName: 'Wiped Pilot',
      };
    });

    await expect(
      AuthService.handleCallback('secret-code', 'expected-state', null, null)
    ).rejects.toThrow(SessionDataError);

    expect((await getAuthDictionary())['2112345678']).toBeUndefined();
    expect(sessionStorage.getItem('oauth_state')).toBeNull();
    expect(sessionStorage.getItem('code_verifier')).toBeNull();
  });

  it('aborts token persistence if a data wipe occurs while waiting for the per-character refresh lock', async () => {
    sessionStorage.setItem('oauth_state', 'expected-state');
    sessionStorage.setItem('code_verifier', 'expected-verifier');

    vi.mocked(exchangeCodeForToken).mockResolvedValueOnce({
      accessToken: 'locked-wiped-access',
      refreshToken: 'locked-wiped-refresh',
      expiresIn: 1199,
      characterId: '2112345678',
      characterName: 'Locked Wiped Pilot',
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
          StatePersistenceService.bumpWipeEpoch();
          const cb =
            typeof optionsOrCallback === 'function' ? optionsOrCallback : maybeCallback;
          if (!cb) throw new Error('Missing lock callback');
          return cb();
        },
      },
    });

    try {
      await expect(
        AuthService.handleCallback('secret-code', 'expected-state', null, null)
      ).rejects.toThrow(SessionDataError);

      expect((await getAuthDictionary())['2112345678']).toBeUndefined();
    } finally {
      Object.defineProperty(navigator, 'locks', {
        configurable: true,
        value: originalLocks,
      });
    }
  });

  it('persists returned JWT scopes on callback and updates grantedScopes on existing bound store character', async () => {
    sessionStorage.setItem('oauth_state', 'expected-state');
    sessionStorage.setItem('code_verifier', 'expected-verifier');
    useBoundStore.getState().updateCharacterStatus('2112345678', {
      ...DEFAULT_OFFLINE_STATUS,
      name: 'Pilot One',
      authExpired: true,
    });

    vi.mocked(exchangeCodeForToken).mockResolvedValueOnce({
      accessToken: 'fresh-access',
      refreshToken: 'fresh-refresh',
      expiresIn: 1199,
      characterId: '2112345678',
      characterName: 'Pilot One',
      scopes: [...CORE_CHORES_SCOPES, ...INTEL_COMMS_SCOPES],
    });

    await AuthService.handleCallback('secret-code', 'expected-state', null, null);

    expect((await getAuthDictionary())['2112345678']).toEqual({
      accessToken: 'fresh-access',
      refreshToken: 'fresh-refresh',
      characterName: 'Pilot One',
      scopes: [...CORE_CHORES_SCOPES, ...INTEL_COMMS_SCOPES],
    });
    expect(useBoundStore.getState().characters['2112345678']?.grantedScopes).toEqual([
      ...CORE_CHORES_SCOPES,
      ...INTEL_COMMS_SCOPES,
    ]);
  });

  it('unions existing character scopes with newly requested scope packs during Add Scopes re-auth', async () => {
    const originalLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      writable: true,
      value: {
        ...originalLocation,
        href: '',
        origin: 'https://clonebay.terribleturtles.dev',
        search: '?characterId=2112345678&packs=corp',
      },
    });

    try {
      // Seed v1 record without explicit scopes array, carrying expired JWT with Intel & Comms scopes
      const expiredJwt = `${btoa(JSON.stringify({ alg: 'RS256' }))}.${btoa(
        JSON.stringify({
          sub: 'CHARACTER:EVE:2112345678',
          exp: 1000,
          scp: [...CORE_CHORES_SCOPES, ...INTEL_COMMS_SCOPES],
        })
      )}.${btoa('sig')}`;
      await addOrUpdateCharacter('2112345678', {
        accessToken: expiredJwt,
        refreshToken: 'ref-1',
        characterName: 'Pilot One',
      });

      await AuthService.startLogin();

      const authUrl = new URL(window.location.href);
      const requestedScopes = (authUrl.searchParams.get('scope') ?? '').split(' ');
      expect(requestedScopes).toEqual([
        ...CORE_CHORES_SCOPES,
        ...INTEL_COMMS_SCOPES,
        ...CORP_DIRECTOR_SCOPES,
      ]);
    } finally {
      Object.defineProperty(window, 'location', {
        configurable: true,
        writable: true,
        value: originalLocation,
      });
    }
  });
});
