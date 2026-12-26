import 'fake-indexeddb/auto';
import { set } from 'idb-keyval';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import LoginPage from '../../../../src/routes/AuthLoginPage';
import {
  addOrUpdateCharacter,
  clearAuthDictionary,
  getAuthDictionary,
} from '../../../../src/auth/AuthRepository';
import { useConfirmStore } from '../../../../src/hooks/useConfirm';
import {
  CORE_CHORES_SCOPES,
  CORP_DIRECTOR_SCOPES,
  ESI_SCOPE,
  INTEL_COMMS_SCOPES,
} from '../../../../src/config/scopePacks';
import { ESI_SCOPES } from '../../../../src/auth/esiAuth';
import * as Pkce from '../../../../src/auth/pkce';
import * as PkceStorage from '../../../../src/utils/PkceStorage';
import * as EsiAuth from '../../../../src/auth/esiAuth';

let mockSearchParams = new URLSearchParams();

vi.mock('../../../../src/lib/navigation', () => ({
  useAppRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useQueryParams: () => mockSearchParams,
  Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

describe('LoginPage', () => {
  const originalLocation = window.location;

  beforeEach(async () => {
    vi.clearAllMocks();
    mockSearchParams = new URLSearchParams();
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

  it('shows pre-flight scope picker for first-time Connect, generates PKCE challenge, and redirects to EVE SSO on Continue', async () => {
    render(<LoginPage />);

    expect(
      await screen.findByRole('heading', { level: 1, name: /Connect EVE Character/i })
    ).toBeInTheDocument();
    expect(screen.getByText(ESI_SCOPE.MANAGE_PLANETS)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Verify OpSec & Scopes/i })).toHaveAttribute(
      'href',
      '/trust'
    );
    expect(window.location.href).toBe('');

    fireEvent.click(screen.getByRole('button', { name: /Continue to CCP \(7 scopes\)/i }));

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
    mockSearchParams = new URLSearchParams('characterId=2112345678');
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

    const corpCheckbox = screen.getByLabelText(/Corp Director/i);
    fireEvent.click(corpCheckbox);
    expect(screen.getByRole('button', { name: /Continue to CCP \(12 scopes\)/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Core Chores Only \(7 scopes\)/i }));

    await waitFor(() => {
      expect(window.location.href).toContain('https://login.eveonline.com/v2/oauth/authorize');
    });

    const url = new URL(window.location.href);
    expect((url.searchParams.get('scope') ?? '').split(' ')).toEqual([...CORE_CHORES_SCOPES]);
  });

  it('clearly displays target character portrait, name, granted packs, and Switch Account reminder on scope pack upgrade', async () => {
    mockSearchParams = new URLSearchParams('characterId=2112345678&packs=corp');
    Object.defineProperty(window, 'location', {
      configurable: true,
      writable: true,
      value: {
        ...originalLocation,
        href: '',
        origin: 'http://localhost:3000',
        search: '?characterId=2112345678&packs=corp',
        assign: vi.fn(),
        replace: vi.fn(),
      },
    });

    await addOrUpdateCharacter('2112345678', {
      accessToken: 'tok-intel',
      refreshToken: 'ref-intel',
      characterName: 'Imagine Wagons Wah-ell',
      scopes: [...CORE_CHORES_SCOPES, ...INTEL_COMMS_SCOPES],
    });

    render(<LoginPage />);

    expect(
      await screen.findByRole('heading', { name: /Update Scopes for Imagine Wagons Wah-ell/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/Changing scopes for/i)).toBeInTheDocument();
    expect(screen.getByAltText(/Imagine Wagons Wah-ell portrait/i)).toBeInTheDocument();
    expect(screen.getByText(/Switch Account/i)).toBeInTheDocument();

    // Both existing granted Intel & Comms and newly requested Corp Director are checked
    expect(screen.getByLabelText(/Intel & Comms/i)).toBeChecked();
    expect(screen.getByLabelText(/Corp Director/i)).toBeChecked();
    expect(screen.getByRole('button', { name: /Continue to CCP \(15 scopes\)/i })).toBeInTheDocument();

    // Uncheck Intel & Comms while keeping Corp Director, then submit
    fireEvent.click(screen.getByLabelText(/Intel & Comms/i));
    fireEvent.click(screen.getByRole('button', { name: /Continue to CCP \(10 scopes\)/i }));

    await waitFor(() => {
      expect(window.location.href).toContain('https://login.eveonline.com/v2/oauth/authorize');
    });

    const url = new URL(window.location.href);
    expect((url.searchParams.get('scope') ?? '').split(' ')).toEqual([
      ...CORE_CHORES_SCOPES,
      ...CORP_DIRECTOR_SCOPES,
    ]);
    expect(PkceStorage.getPendingAuthTarget()).toEqual({
      characterId: '2112345678',
      characterName: 'Imagine Wagons Wah-ell',
      hasRequestedPacks: true,
    });
  });

  it('surfaces StorageError and allows user-confirmed Reset Corrupted Auth Storage recovery on preflight', async () => {
    mockSearchParams = new URLSearchParams('characterId=2112345678');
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

    await set('eve_auth_tokens', {
      '2112345678': {
        accessToken: 'tok-corrupt',
        refreshToken: 'ref-corrupt',
        characterName: 'Corrupt Pilot',
        unexpectedField: true,
      },
    });

    render(<LoginPage />);

    expect(
      await screen.findByRole('heading', { name: /Unable to Start EVE SSO Sign-In/i })
    ).toBeInTheDocument();
    const resetButton = screen.getByRole('button', { name: /Reset Corrupted Auth Storage/i });
    expect(resetButton).toBeInTheDocument();

    // Cancelling confirmation must NOT clear storage
    fireEvent.click(resetButton);
    await waitFor(() => {
      expect(useConfirmStore.getState().pending?.title).toBe('Reset Corrupted Auth Storage');
    });
    useConfirmStore.getState().respond(false);
    await expect(getAuthDictionary()).rejects.toThrow();

    // Confirming clears auth storage and recovers the preflight picker
    fireEvent.click(resetButton);
    await waitFor(() => {
      expect(useConfirmStore.getState().pending?.title).toBe('Reset Corrupted Auth Storage');
    });
    useConfirmStore.getState().respond(true);

    expect(
      await screen.findByRole('heading', { level: 1, name: /Connect EVE Character/i })
    ).toBeInTheDocument();
    expect(await getAuthDictionary()).toEqual({});
  });
});
