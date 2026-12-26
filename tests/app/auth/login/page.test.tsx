import 'fake-indexeddb/auto';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import LoginPage from '../../../../src/routes/AuthLoginPage';
import { addOrUpdateCharacter, clearAuthDictionary } from '../../../../src/auth/AuthRepository';
import {
  CORE_CHORES_SCOPES,
  CORP_DIRECTOR_SCOPES,
  INTEL_COMMS_SCOPES,
} from '../../../../src/config/scopePacks';
import { ESI_SCOPES } from '../../../../src/auth/esiAuth';
import * as Pkce from '../../../../src/auth/pkce';
import * as PkceStorage from '../../../../src/utils/PkceStorage';
import * as EsiAuth from '../../../../src/auth/esiAuth';

vi.mock('../../../../src/lib/navigation', () => ({
  useAppRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

describe('LoginPage', () => {
  const originalLocation = window.location;

  beforeEach(async () => {
    vi.clearAllMocks();
    await clearAuthDictionary();
    Object.defineProperty(window, 'location', {
      configurable: true,
      writable: true,
      value: {
        ...originalLocation,
        href: '',
        origin: 'http://localhost:3000',
        search: '',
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

  it('shows the scope-pack Re-Auth picker for an existing pilot and allows downgrading to Core Chores only', async () => {
    Object.defineProperty(window, 'location', {
      configurable: true,
      writable: true,
      value: {
        ...originalLocation,
        href: '',
        origin: 'http://localhost:3000',
        search: '?characterId=2112345678',
        assign: vi.fn(),
        replace: vi.fn(),
      },
    });

    await addOrUpdateCharacter('2112345678', {
      accessToken: 'tok-full',
      refreshToken: 'ref-full',
      characterName: 'Main Multiboxer',
      scopes: [...CORE_CHORES_SCOPES, ...INTEL_COMMS_SCOPES, ...CORP_DIRECTOR_SCOPES],
    });

    render(<LoginPage />);

    expect(
      await screen.findByRole('heading', { name: /Re-authenticate Main Multiboxer/i })
    ).toBeInTheDocument();
    expect(window.location.href).toBe('');
    expect(screen.getByRole('button', { name: /Continue to CCP \(15 scopes\)/i })).toBeInTheDocument();

    // Uncheck Corp Director -> 12 scopes
    const corpCheckbox = screen.getByLabelText(/Corp Director/i);
    fireEvent.click(corpCheckbox);
    expect(screen.getByRole('button', { name: /Continue to CCP \(12 scopes\)/i })).toBeInTheDocument();

    // One-click Core Chores Only -> 7 scopes
    fireEvent.click(screen.getByRole('button', { name: /Core Chores Only \(7 scopes\)/i }));

    await waitFor(() => {
      expect(window.location.href).toContain('https://login.eveonline.com/v2/oauth/authorize');
    });

    const url = new URL(window.location.href);
    expect((url.searchParams.get('scope') ?? '').split(' ')).toEqual([...CORE_CHORES_SCOPES]);
  });
});
