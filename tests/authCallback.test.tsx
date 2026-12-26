// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import '@testing-library/jest-dom';
import { StrictMode } from 'react';
import { set } from 'idb-keyval';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import CallbackPage from '../src/routes/AuthCallbackPage';
import { exchangeCodeForToken } from '../src/services/esi/ssoClient';
import { clearAuthDictionary, getAuthDictionary } from '../src/auth/AuthRepository';
import { useConfirmStore } from '../src/hooks/useConfirm';
import { useBoundStore } from '../src/store/useBoundStore';
import { DEFAULT_OFFLINE_STATUS } from '../src/store/slices/types';

const mockPush = vi.fn();
const mockReplace = vi.fn();
let mockSearchParams = new URLSearchParams();

vi.mock('../src/lib/navigation', () => ({
  useAppRouter: () => ({ push: mockPush, replace: mockReplace }),
  useQueryParams: () => mockSearchParams
}));

vi.mock('../src/services/esi/ssoClient', () => ({
  exchangeCodeForToken: vi.fn()
}));

describe('Auth Callback', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    sessionStorage.clear();
    await clearAuthDictionary();
    mockSearchParams = new URLSearchParams();
    window.history.replaceState(null, '', '/auth/callback?code=initial&state=initial');
    vi.stubEnv('NEXT_PUBLIC_EVE_CLIENT_ID', 'test-client-id');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('CSRF state mismatch throws an explicit Error', async () => {
    mockSearchParams.set('code', 'test-code');
    mockSearchParams.set('state', 'wrong-state');
    
    sessionStorage.setItem('oauth_state', 'expected-state');
    sessionStorage.setItem('code_verifier', 'test-verifier');

    render(<CallbackPage />);

    await waitFor(() => {
      expect(screen.getByText('Authentication Failed')).toBeInTheDocument();
      expect(screen.getByText('Invalid state parameter (CSRF mismatch).')).toBeInTheDocument();
    });
  });

  it('successfully exchanges code and updates character', async () => {
    mockSearchParams.set('code', 'test-code');
    mockSearchParams.set('state', 'correct-state');
    
    sessionStorage.setItem('oauth_state', 'correct-state');
    sessionStorage.setItem('code_verifier', 'test-verifier');

    useBoundStore.getState().updateCharacterStatus('123456789', {
      ...DEFAULT_OFFLINE_STATUS,
      name: 'Test Character',
      authExpired: true,
    });

    vi.mocked(exchangeCodeForToken).mockResolvedValue({
      accessToken: 'fake-access',
      refreshToken: 'fake-refresh',
      expiresIn: 1200,
      characterId: '123456789',
      characterName: 'Test Character'
    });

    render(<CallbackPage />);

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/');
    });
    expect(mockPush).not.toHaveBeenCalled();
    expect(window.location.search).toBe('');

    const authDict = await getAuthDictionary();
    expect(authDict['123456789']).toEqual({
      accessToken: 'fake-access',
      refreshToken: 'fake-refresh',
      characterName: 'Test Character'
    });
    expect(useBoundStore.getState().characters['123456789']?.authExpired).toBe(false);
  });

  it('guards against React StrictMode double-execution and clears PKCE storage once', async () => {
    mockSearchParams.set('code', 'strict-code');
    mockSearchParams.set('state', 'strict-state');

    sessionStorage.setItem('oauth_state', 'strict-state');
    sessionStorage.setItem('code_verifier', 'strict-verifier');

    vi.mocked(exchangeCodeForToken).mockResolvedValue({
      accessToken: 'strict-access',
      refreshToken: 'strict-refresh',
      expiresIn: 1200,
      characterId: '987654321',
      characterName: 'Strict Pilot',
    });

    render(
      <StrictMode>
        <CallbackPage />
      </StrictMode>
    );

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/');
    });
    expect(mockPush).not.toHaveBeenCalled();
    expect(window.location.search).toBe('');

    expect(exchangeCodeForToken).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('Authentication Failed')).not.toBeInTheDocument();
    expect(sessionStorage.getItem('oauth_state')).toBeNull();
    expect(sessionStorage.getItem('code_verifier')).toBeNull();
  });

  it('surfaces ?error and error_description query params when PKCE state matches, cleans up PKCE session storage, and navigates home on Return to Terminal', async () => {
    mockSearchParams.set('state', 'pending-state');
    mockSearchParams.set('error', 'access_denied');
    mockSearchParams.set('error_description', 'The user denied the authorization request');
    sessionStorage.setItem('oauth_state', 'pending-state');
    sessionStorage.setItem('code_verifier', 'pending-verifier');

    render(<CallbackPage />);

    await waitFor(() => {
      expect(screen.getByText('Authentication Failed')).toBeInTheDocument();
      expect(
        screen.getByText(/The user denied the authorization request/i)
      ).toBeInTheDocument();
      expect(screen.getByText(/access_denied/i)).toBeInTheDocument();
    });

    expect(exchangeCodeForToken).not.toHaveBeenCalled();
    expect(window.location.search).toBe('');
    expect(sessionStorage.getItem('oauth_state')).toBeNull();
    expect(sessionStorage.getItem('code_verifier')).toBeNull();

    const recoveryButton = screen.getByRole('button', { name: /Return to Fleet/i });
    fireEvent.click(recoveryButton);
    expect(mockReplace).toHaveBeenCalledWith('/');
    expect(mockPush).not.toHaveBeenCalled();

    const retryButton = screen.getByRole('button', { name: /Try Again/i });
    fireEvent.click(retryButton);
    expect(mockReplace).toHaveBeenCalledWith('/auth/login');
  });

  it('rejects unauthenticated or CSRF-mismatched ?error query params before rendering or logging error_description', async () => {
    mockSearchParams.set('state', 'wrong-state');
    mockSearchParams.set('error', 'access_denied');
    mockSearchParams.set('error_description', 'Attacker controlled message');
    sessionStorage.setItem('oauth_state', 'pending-state');
    sessionStorage.setItem('code_verifier', 'pending-verifier');

    render(<CallbackPage />);

    await waitFor(() => {
      expect(screen.getByText('Authentication Failed')).toBeInTheDocument();
      expect(screen.getByText('Invalid state parameter (CSRF mismatch).')).toBeInTheDocument();
    });

    expect(screen.queryByText(/Attacker controlled message/i)).not.toBeInTheDocument();
    expect(window.location.search).toBe('');
  });

  it('serializes handleCallback IDB write via navigator.locks for the authenticated character', async () => {
    mockSearchParams.set('code', 'lock-code');
    mockSearchParams.set('state', 'lock-state');
    sessionStorage.setItem('oauth_state', 'lock-state');
    sessionStorage.setItem('code_verifier', 'lock-verifier');

    const events: string[] = [];
    let releaseExistingRefreshLock!: () => void;
    const existingRefreshBarrier = new Promise<void>((resolve) => {
      releaseExistingRefreshLock = resolve;
    });

    const originalLocks = navigator.locks;
    Object.defineProperty(navigator, 'locks', {
      configurable: true,
      value: {
        request: async (
          name: string,
          optionsOrCallback: LockOptions | (() => Promise<unknown>),
          maybeCallback?: () => Promise<unknown>
        ) => {
          events.push(`lock-request:${name}`);
          await existingRefreshBarrier;
          events.push(`lock-acquired:${name}`);
          const cb =
            typeof optionsOrCallback === 'function' ? optionsOrCallback : maybeCallback;
          if (!cb) {
            throw new Error('Missing lock callback');
          }
          return cb();
        },
      },
    });

    vi.mocked(exchangeCodeForToken).mockResolvedValue({
      accessToken: 'callback-locked-access',
      refreshToken: 'callback-locked-refresh',
      expiresIn: 1200,
      characterId: '555666777',
      characterName: 'Locked Pilot',
    });

    try {
      render(<CallbackPage />);

      await waitFor(() => {
        expect(events).toContain('lock-request:eve_oauth_refresh:555666777');
      });

      // Before the lock is granted, callback must NOT have written over in-flight refresh state
      expect((await getAuthDictionary())['555666777']).toBeUndefined();
      expect(mockReplace).not.toHaveBeenCalled();

      releaseExistingRefreshLock();

      await waitFor(() => {
        expect(mockReplace).toHaveBeenCalledWith('/');
      });

      expect(events).toEqual([
        'lock-request:eve_oauth_refresh:555666777',
        'lock-acquired:eve_oauth_refresh:555666777',
        'lock-request:clonebay_wipe_lifecycle_lock',
        'lock-acquired:clonebay_wipe_lifecycle_lock',
      ]);
      expect((await getAuthDictionary())['555666777']).toEqual({
        accessToken: 'callback-locked-access',
        refreshToken: 'callback-locked-refresh',
        characterName: 'Locked Pilot',
      });
    } finally {
      Object.defineProperty(navigator, 'locks', {
        configurable: true,
        value: originalLocks,
      });
    }
  });

  it('offers user-confirmed Reset Corrupted Auth Storage recovery when callback hits StorageError', async () => {
    mockSearchParams.set('code', 'corrupt-code');
    mockSearchParams.set('state', 'corrupt-state');
    sessionStorage.setItem('oauth_state', 'corrupt-state');
    sessionStorage.setItem('code_verifier', 'corrupt-verifier');

    await set('eve_auth_tokens', {
      corruptPilot: {
        accessToken: 'bad',
        refreshToken: 'bad',
        characterName: 'Corrupt',
        unexpectedField: true,
      },
    });

    vi.mocked(exchangeCodeForToken).mockResolvedValueOnce({
      accessToken: 'fresh-access',
      refreshToken: 'fresh-refresh',
      expiresIn: 1200,
      characterId: '123456789',
      characterName: 'Healthy Pilot',
    });

    render(<CallbackPage />);

    expect(await screen.findByText('Authentication Failed')).toBeInTheDocument();
    const resetButton = screen.getByRole('button', { name: /Reset Corrupted Auth Storage/i });
    expect(resetButton).toBeInTheDocument();

    // Cancelling confirmation leaves storage untouched
    fireEvent.click(resetButton);
    await waitFor(() => {
      expect(useConfirmStore.getState().pending?.title).toBe('Reset Corrupted Auth Storage');
    });
    useConfirmStore.getState().respond(false);
    await expect(getAuthDictionary()).rejects.toThrow();
    expect(mockReplace).not.toHaveBeenCalled();

    // Confirming clears corrupted storage and redirects to /auth/login
    fireEvent.click(resetButton);
    await waitFor(() => {
      expect(useConfirmStore.getState().pending?.title).toBe('Reset Corrupted Auth Storage');
    });
    useConfirmStore.getState().respond(true);

    await waitFor(() => {
      expect(mockReplace).toHaveBeenCalledWith('/auth/login');
    });
    expect(await getAuthDictionary()).toEqual({});
  });
});


