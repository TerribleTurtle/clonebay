// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { set } from 'idb-keyval';
import { AuthService } from '../../src/services/AuthService';
import { StatePersistenceService } from '../../src/services/StatePersistenceService';
import { exchangeCodeForToken } from '../../src/services/esi/ssoClient';
import * as AuthRepository from '../../src/auth/AuthRepository';
import {
  addOrUpdateCharacter,
  clearAuthDictionary,
  getAuthDictionary,
  StorageError,
} from '../../src/auth/AuthRepository';
import {
  CORE_CHORES_SCOPES,
  CORP_DIRECTOR_SCOPES,
  INTEL_COMMS_SCOPES,
} from '../../src/config/scopePacks';
import { CsrfError, SessionDataError, SsoError } from '../../src/errors/AuthErrors';
import { useBoundStore } from '../../src/store/useBoundStore';
import { useSettingsStore } from '../../src/store/useSettingsStore';
import { DEFAULT_OFFLINE_STATUS } from '../../src/store/slices/types';

vi.mock('../../src/services/esi/ssoClient', () => ({
  exchangeCodeForToken: vi.fn(),
}));

describe('AuthService', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    sessionStorage.clear();
    await clearAuthDictionary();
    useSettingsStore.getState().resetToDefaults();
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

  it('seeds brand-new pilots immediately into useBoundStore and flushes persistence on callback, plus reports cross-account mismatch feedback', async () => {
    const flushSpy = vi.spyOn(StatePersistenceService, 'flush');
    sessionStorage.setItem('oauth_state', 'expected-state');
    sessionStorage.setItem('code_verifier', 'expected-verifier');
    sessionStorage.setItem(
      'oauth_pending_target',
      JSON.stringify({
        characterId: '2112345679',
        characterName: 'Target Alt',
        hasRequestedPacks: false,
      })
    );

    vi.mocked(exchangeCodeForToken).mockResolvedValueOnce({
      accessToken: 'fresh-access',
      refreshToken: 'fresh-refresh',
      expiresIn: 1199,
      characterId: '2112345678',
      characterName: 'Other Account Alt',
      scopes: [...CORE_CHORES_SCOPES],
    });

    await AuthService.handleCallback('secret-code', 'expected-state', null, null);

    expect(useBoundStore.getState().characters['2112345678']).toMatchObject({
      name: 'Other Account Alt',
      authExpired: false,
      grantedScopes: [...CORE_CHORES_SCOPES],
    });
    expect(flushSpy).toHaveBeenCalled();
    expect(sessionStorage.getItem('oauth_pending_target')).toBeNull();
    const rawFeedback = sessionStorage.getItem('oauth_auth_feedback');
    expect(rawFeedback).not.toBeNull();
    expect(JSON.parse(rawFeedback ?? '{}')).toMatchObject({
      type: 'warning',
      title: 'Authorized Other Account Alt',
      description: expect.stringContaining('Target Alt'),
    });
  });

  it('clears stale oauth_pending_target on Add Pilot login so abandoned Re-Auth does not leak warning toasts', async () => {
    const originalLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      writable: true,
      value: {
        ...originalLocation,
        href: '',
        origin: 'https://clonebay.terribleturtles.dev',
        search: '',
      },
    });

    try {
      sessionStorage.setItem(
        'oauth_pending_target',
        JSON.stringify({
          characterId: '2112345679',
          characterName: 'Abandoned Target',
          hasRequestedPacks: true,
        })
      );

      await AuthService.startLogin();

      expect(sessionStorage.getItem('oauth_pending_target')).toBeNull();
    } finally {
      Object.defineProperty(window, 'location', {
        configurable: true,
        writable: true,
        value: originalLocation,
      });
    }
  });

  it('does not leak live pilots into useBoundStore during handleCallback while Mock Mode is active', async () => {
    useSettingsStore.getState().setMockMode(true);
    sessionStorage.setItem('oauth_state', 'expected-state');
    sessionStorage.setItem('code_verifier', 'expected-verifier');

    vi.mocked(exchangeCodeForToken).mockResolvedValueOnce({
      accessToken: 'live-access',
      refreshToken: 'live-refresh',
      expiresIn: 1199,
      characterId: '2112345678',
      characterName: 'Live Pilot',
      scopes: [...CORE_CHORES_SCOPES],
    });

    await AuthService.handleCallback('secret-code', 'expected-state', null, null);

    expect((await getAuthDictionary())['2112345678']?.characterName).toBe('Live Pilot');
    expect(useBoundStore.getState().characters['2112345678']).toBeUndefined();
  });

  it('ignores non-numeric or unknown characterId query params so crafted links cannot spoof auth target toasts', async () => {
    const originalLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      writable: true,
      value: {
        ...originalLocation,
        href: '',
        origin: 'https://clonebay.terribleturtles.dev',
        search: '?characterId=Visit%20evil.example',
      },
    });

    try {
      await AuthService.startLogin();
      expect(sessionStorage.getItem('oauth_pending_target')).toBeNull();
    } finally {
      Object.defineProperty(window, 'location', {
        configurable: true,
        writable: true,
        value: originalLocation,
      });
    }
  });

  it('replaces existing scopes when replaceScopes is true so Re-Auth can downgrade a 15-scope pilot to Core Chores only', async () => {
    const originalLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      writable: true,
      value: {
        ...originalLocation,
        href: '',
        origin: 'https://clonebay.terribleturtles.dev',
        search: '?characterId=2112345678',
      },
    });

    try {
      await addOrUpdateCharacter('2112345678', {
        accessToken: 'tok-full',
        refreshToken: 'ref-full',
        characterName: 'Legacy Full Pilot',
        scopes: [...CORE_CHORES_SCOPES, ...INTEL_COMMS_SCOPES, ...CORP_DIRECTOR_SCOPES],
      });

      const pending = await AuthService.getPendingReauthContext();
      expect(pending).toEqual({
        characterId: '2112345678',
        characterName: 'Legacy Full Pilot',
        grantedPacks: ['core', 'intel', 'corp'],
      });

      await AuthService.startLogin({
        characterId: '2112345678',
        packs: ['core'],
        replaceScopes: true,
      });

      const authUrl = new URL(window.location.href);
      expect((authUrl.searchParams.get('scope') ?? '').split(' ')).toEqual([...CORE_CHORES_SCOPES]);
    } finally {
      Object.defineProperty(window, 'location', {
        configurable: true,
        writable: true,
        value: originalLocation,
      });
    }
  });

  it('clears IDB and aborts without updating Zustand if a wipe occurs during addOrUpdateCharacter', async () => {
    sessionStorage.setItem('oauth_state', 'expected-state');
    sessionStorage.setItem('code_verifier', 'expected-verifier');

    vi.mocked(exchangeCodeForToken).mockResolvedValueOnce({
      accessToken: 'raced-access',
      refreshToken: 'raced-refresh',
      expiresIn: 1199,
      characterId: '2112345678',
      characterName: 'Raced Pilot',
      scopes: [...CORE_CHORES_SCOPES],
    });

    const originalAddOrUpdate = AuthRepository.addOrUpdateCharacter;
    const addSpy = vi
      .spyOn(AuthRepository, 'addOrUpdateCharacter')
      .mockImplementationOnce(async (characterId, authData) => {
        await originalAddOrUpdate(characterId, authData);
        // Simulate concurrent data wipe completing while addOrUpdateCharacter was in flight
        StatePersistenceService.bumpWipeEpoch();
      });

    try {
      await expect(
        AuthService.handleCallback('secret-code', 'expected-state', null, null)
      ).rejects.toThrow(SessionDataError);

      expect(await getAuthDictionary()).toEqual({});
      expect(useBoundStore.getState().characters['2112345678']).toBeUndefined();
      expect(sessionStorage.getItem('oauth_auth_feedback')).toBeNull();
    } finally {
      addSpy.mockRestore();
    }
  });

  it('throws SessionDataError without navigating when sessionStorage blocks PKCE writes in startLogin', async () => {
    const originalLocation = window.location;
    Object.defineProperty(window, 'location', {
      configurable: true,
      writable: true,
      value: {
        ...originalLocation,
        href: '',
        origin: 'https://clonebay.terribleturtles.dev',
        search: '',
      },
    });

    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Storage disabled', 'SecurityError');
    });

    try {
      await expect(AuthService.startLogin()).rejects.toThrow(SessionDataError);
      expect(window.location.href).toBe('');
      expect(sessionStorage.getItem('oauth_state')).toBeNull();
      expect(sessionStorage.getItem('code_verifier')).toBeNull();
    } finally {
      setItemSpy.mockRestore();
      Object.defineProperty(window, 'location', {
        configurable: true,
        writable: true,
        value: originalLocation,
      });
    }
  });

  it('re-throws StorageError on scope preflight instead of silently stripping optional packs', async () => {
    useBoundStore.getState().updateCharacterStatus('2112345678', {
      ...DEFAULT_OFFLINE_STATUS,
      name: 'Corrupt Storage Pilot',
    });

    await set('eve_auth_tokens', {
      '2112345678': {
        accessToken: 'tok',
        refreshToken: 'ref',
        characterName: 'Corrupt Storage Pilot',
        corruptField: true,
      },
    });

    await expect(AuthService.getTargetCharacterContext('2112345678')).rejects.toThrow(StorageError);
    await expect(
      AuthService.startLogin({ characterId: '2112345678', packs: ['core'], replaceScopes: true })
    ).rejects.toThrow(StorageError);

    await AuthService.resetCorruptedAuthStorage();
    expect(await getAuthDictionary()).toEqual({});
    expect(useBoundStore.getState().characters['2112345678']?.authExpired).toBe(true);
  });

  it('aborts callback persistence via cross-tab wipe guard when another tab clears localStorage before storage event fires', async () => {
    sessionStorage.setItem('oauth_state', 'expected-state');
    sessionStorage.setItem('code_verifier', 'expected-verifier');

    // Simulate Tab B running localStorage.clear() during Tab A's token exchange WITHOUT delivering a storage event yet
    vi.mocked(exchangeCodeForToken).mockImplementationOnce(async () => {
      localStorage.clear();
      return {
        accessToken: 'fresh-access',
        refreshToken: 'fresh-refresh',
        expiresIn: 1199,
        characterId: '2112345678',
        characterName: 'Wiped Tab Pilot',
        scopes: [...CORE_CHORES_SCOPES],
      };
    });

    await expect(
      AuthService.handleCallback('secret-code', 'expected-state', null, null)
    ).rejects.toThrow(SessionDataError);

    expect(await getAuthDictionary()).toEqual({});
    expect(useBoundStore.getState().characters['2112345678']).toBeUndefined();
    expect(localStorage.getItem('clonebay-storage')).toBeNull();
  });
});
