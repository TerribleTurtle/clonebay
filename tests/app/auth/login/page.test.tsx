import { render, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import LoginPage from '../../../../src/routes/AuthLoginPage';
import { ESI_SCOPES } from '../../../../src/auth/esiAuth';
import * as Pkce from '../../../../src/auth/pkce';
import * as PkceStorage from '../../../../src/utils/PkceStorage';
import * as EsiAuth from '../../../../src/auth/esiAuth';

vi.mock('../../../../src/lib/navigation', () => ({
  useAppRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

describe('LoginPage', () => {
  const originalLocation = window.location;

  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(window, 'location', {
      configurable: true,
      writable: true,
      value: {
        ...originalLocation,
        href: '',
        origin: 'http://localhost:3000',
        assign: vi.fn(),
        replace: vi.fn(),
      },
    });

    vi.stubEnv('NEXT_PUBLIC_EVE_CLIENT_ID', 'test-client-id');
    vi.stubEnv('NEXT_PUBLIC_EVE_CALLBACK_URL', 'http://localhost:3000/auth/callback');

    vi.spyOn(PkceStorage, 'setPkceState');
    vi.spyOn(PkceStorage, 'setCodeVerifier');
    vi.spyOn(Pkce, 'generateRandomString').mockReturnValue('mock-random-string');
    vi.spyOn(Pkce, 'generateCodeChallenge').mockResolvedValue('mock-challenge');
    vi.spyOn(EsiAuth, 'buildEsiAuthUrl');
  });

  afterEach(() => {
    Object.defineProperty(window, 'location', {
      configurable: true,
      writable: true,
      value: originalLocation,
    });
    vi.unstubAllEnvs();
  });

  it('generates PKCE challenge, stores state/verifier, and redirects to EVE SSO with correct scopes', async () => {
    render(<LoginPage />);

    await waitFor(() => {
      expect(window.location.href).toContain('https://login.eveonline.com/v2/oauth/authorize');
    });

    expect(PkceStorage.setPkceState).toHaveBeenCalledWith('mock-random-string');
    expect(PkceStorage.setCodeVerifier).toHaveBeenCalledWith('mock-random-string');

    const url = new URL(window.location.href);
    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('client_id')).toBe('test-client-id');
    expect(url.searchParams.get('redirect_uri')).toBe('http://localhost:3000/auth/callback');
    expect(url.searchParams.get('code_challenge')).toBe('mock-challenge');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('scope')).toBe(ESI_SCOPES.join(' '));
  });
});
