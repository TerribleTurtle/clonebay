// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { render, screen, waitFor, fireEvent, act } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../src/App';
import { AppErrorBoundary } from '../../src/components/AppErrorBoundary';
import * as AuthRepository from '../../src/auth/AuthRepository';
import { useEsiWorkerManager } from '../../src/hooks/useEsiWorkerManager';
import { useConfirmStore } from '../../src/hooks/useConfirm';
import { AuthService } from '../../src/services/AuthService';
import { StatePersistenceService } from '../../src/services/StatePersistenceService';
import { useLogStore } from '../../src/store/useLogStore';
import { useSettingsStore } from '../../src/store/useSettingsStore';
import { setAuthFeedback } from '../../src/utils/PkceStorage';

vi.mock('../../src/hooks/useEsiWorkerManager', () => ({
  useEsiWorkerManager: vi.fn(),
}));

describe('App SPA client routing, trailing slashes, metadata & zodCspConfig boot order', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState(null, '', '/');
  });

  afterEach(() => {
    StatePersistenceService.cleanup();
    localStorage.clear();
    sessionStorage.clear();
    window.history.replaceState(null, '', '/');
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('imports zodCspConfig on line 1 of src/main.tsx before any schema or app module', () => {
    const mainSource = readFileSync(path.join(process.cwd(), 'src', 'main.tsx'), 'utf8');
    const firstNonEmptyLine = mainSource
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line.length > 0);

    expect(firstNonEmptyLine).toBe("import './lib/zodCspConfig';");
  });

  it('matches all SPA routes with and without trailing slashes and updates document metadata', async () => {
    const cases: Array<{
      url: string;
      heading: RegExp;
      expectedTitle: string;
      expectedRobots: string | null;
    }> = [
      {
        url: '/',
        heading: /^Fleet Overview$/i,
        expectedTitle: 'Clone Bay | Unofficial Multibox Command Center',
        expectedRobots: null,
      },
      {
        url: '/fleet',
        heading: /^Fleet Matrix$/i,
        expectedTitle: 'Fleet Matrix | Clone Bay (Unofficial)',
        expectedRobots: null,
      },
      {
        url: '/fleet/',
        heading: /^Fleet Matrix$/i,
        expectedTitle: 'Fleet Matrix | Clone Bay (Unofficial)',
        expectedRobots: null,
      },
      {
        url: '/pi',
        heading: /^PI Colonies$/i,
        expectedTitle: 'PI Colonies | Clone Bay (Unofficial)',
        expectedRobots: null,
      },
      {
        url: '/pi/',
        heading: /^PI Colonies$/i,
        expectedTitle: 'PI Colonies | Clone Bay (Unofficial)',
        expectedRobots: null,
      },
      {
        url: '/industry',
        heading: /^Industry & Skills$/i,
        expectedTitle: 'Industry & Skills | Clone Bay (Unofficial)',
        expectedRobots: null,
      },
      {
        url: '/industry/',
        heading: /^Industry & Skills$/i,
        expectedTitle: 'Industry & Skills | Clone Bay (Unofficial)',
        expectedRobots: null,
      },
      {
        url: '/trust',
        heading: /Trust & Legal Protocol/i,
        expectedTitle: 'Trust & Legal | Clone Bay (Unofficial)',
        expectedRobots: null,
      },
      {
        url: '/trust/',
        heading: /Trust & Legal Protocol/i,
        expectedTitle: 'Trust & Legal | Clone Bay (Unofficial)',
        expectedRobots: null,
      },
      {
        url: '/privacy',
        heading: /Privacy Protocol/i,
        expectedTitle: 'Privacy Protocol | Clone Bay (Unofficial)',
        expectedRobots: null,
      },
      {
        url: '/privacy/',
        heading: /Privacy Protocol/i,
        expectedTitle: 'Privacy Protocol | Clone Bay (Unofficial)',
        expectedRobots: null,
      },
      {
        url: '/settings',
        heading: /^Settings$/i,
        expectedTitle: 'Settings | Clone Bay (Unofficial)',
        expectedRobots: 'noindex, nofollow',
      },
      {
        url: '/settings/',
        heading: /^Settings$/i,
        expectedTitle: 'Settings | Clone Bay (Unofficial)',
        expectedRobots: 'noindex, nofollow',
      },
      {
        url: '/debug',
        heading: /Diagnostic Terminal/i,
        expectedTitle: 'Diagnostic Terminal | Clone Bay (Unofficial)',
        expectedRobots: 'noindex, nofollow',
      },
      {
        url: '/debug/',
        heading: /Diagnostic Terminal/i,
        expectedTitle: 'Diagnostic Terminal | Clone Bay (Unofficial)',
        expectedRobots: 'noindex, nofollow',
      },
    ];

    for (const routeCase of cases) {
      window.history.replaceState(null, '', routeCase.url);
      const { unmount } = render(<App />);

      expect(screen.getByRole('heading', { name: routeCase.heading })).toBeInTheDocument();
      await waitFor(() => {
        expect(document.title).toBe(routeCase.expectedTitle);
      });

      const robotsTag = document.head.querySelector('meta[name="robots"]');
      if (routeCase.expectedRobots === null) {
        expect(robotsTag).toBeNull();
      } else {
        expect(robotsTag?.getAttribute('content')).toBe(routeCase.expectedRobots);
      }

      unmount();
    }
  });

  it('matches /auth/login and /auth/login/ and /auth/callback and /auth/callback/ plus client 404 fallback', async () => {
    const startLoginSpy = vi.spyOn(AuthService, 'startLogin').mockResolvedValue();
    const handleCallbackSpy = vi
      .spyOn(AuthService, 'handleCallback')
      .mockRejectedValue(new Error('Missing state'));

    for (const loginPath of ['/auth/login', '/auth/login/']) {
      window.history.replaceState(null, '', loginPath);
      const { unmount } = render(<App />);
      expect(
        await screen.findByRole('heading', { level: 1, name: /Connect EVE Character/i })
      ).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /Continue to CCP/i }));
      await waitFor(() => {
        expect(startLoginSpy).toHaveBeenCalled();
      });
      startLoginSpy.mockClear();
      unmount();
    }

    for (const callbackPath of ['/auth/callback', '/auth/callback/']) {
      window.history.replaceState(null, '', `${callbackPath}?code=pct%2520code&state=xyz`);
      const { unmount } = render(<App />);
      await waitFor(() => {
        expect(handleCallbackSpy).toHaveBeenCalledWith('pct%20code', 'xyz', null, null);
        expect(screen.getByText('Authentication Failed')).toBeInTheDocument();
      });
      handleCallbackSpy.mockClear();
      unmount();
    }

    window.history.replaceState(null, '', '/unknown-sector');
    const { unmount } = render(<App />);
    expect(screen.getByRole('heading', { name: /404: Page Not Found/i })).toBeInTheDocument();
    unmount();
  });

  it('catches render errors in AppErrorBoundary and recovers on Reload View', () => {
    let shouldCrash = true;
    function VolatileComponent() {
      if (shouldCrash) {
        throw new Error('Subsystem fault');
      }
      return <div>Subsystem online</div>;
    }

    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      render(
        <AppErrorBoundary>
          <VolatileComponent />
        </AppErrorBoundary>
      );

      expect(screen.getByText('Unexpected Application Error')).toBeInTheDocument();
      expect(screen.getByText('Subsystem fault')).toBeInTheDocument();

      shouldCrash = false;
      fireEvent.click(screen.getByRole('button', { name: /Reload View/i }));
      expect(screen.getByText('Subsystem online')).toBeInTheDocument();
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });

  it('consumes auth feedback toast on SPA /auth/callback -> / navigation and disables worker & 1-3 hotkeys on /auth/*', async () => {
    vi.spyOn(AuthService, 'handleCallback').mockImplementation(async () => {
      setAuthFeedback({
        type: 'success',
        title: 'Pilot Connected',
        description: 'Vexor Pilot is now linked.',
      });
    });

    window.history.replaceState(null, '', '/auth/login');
    const loginView = render(<App />);
    expect(
      await screen.findByRole('heading', { level: 1, name: /Connect EVE Character/i })
    ).toBeInTheDocument();
    expect(vi.mocked(useEsiWorkerManager)).toHaveBeenCalledWith(false);
    expect(vi.mocked(useEsiWorkerManager)).not.toHaveBeenCalledWith(true);

    fireEvent.keyDown(window, { key: '2' });
    expect(window.location.pathname).toBe('/auth/login');
    loginView.unmount();

    vi.mocked(useEsiWorkerManager).mockClear();
    window.history.replaceState(null, '', '/auth/callback?code=valid&state=ok');
    const callbackView = render(<App />);

    expect(await screen.findByText('Pilot Connected')).toBeInTheDocument();
    expect(screen.getByText('Vexor Pilot is now linked.')).toBeInTheDocument();
    expect(window.location.pathname).toBe('/');
    expect(vi.mocked(useEsiWorkerManager)).toHaveBeenCalledWith(true);
    callbackView.unmount();
  });

  it('renders LegacyDomainNotice outside CockpitShell on clonebay.app with zero worker calls', () => {
    const locSpy = vi.spyOn(window, 'location', 'get').mockReturnValue({
      ...window.location,
      hostname: 'clonebay.app',
    });
    const initSpy = vi.spyOn(StatePersistenceService, 'init');

    try {
      const { unmount } = render(<App />);
      expect(screen.getByRole('heading', { name: /Clone Bay has moved/i })).toBeInTheDocument();
      expect(vi.mocked(useEsiWorkerManager)).not.toHaveBeenCalled();
      expect(initSpy).not.toHaveBeenCalled();
      unmount();
    } finally {
      initSpy.mockRestore();
      locSpy.mockRestore();
    }
  });

  it('catches shell worker throws in outer AppErrorBoundary and recovers via /debug navigation and Clear Local Cache wipe', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const clearAuthSpy = vi.spyOn(AuthRepository, 'clearAuthDictionary').mockResolvedValue();
    let shouldCrashWorker = true;
    vi.mocked(useEsiWorkerManager).mockImplementation(() => {
      if (shouldCrashWorker) {
        throw new Error('Worker boot failed');
      }
    });

    try {
      window.history.replaceState(null, '', '/');
      const { unmount } = render(<App />);

      expect(screen.getByText('Unexpected Application Error')).toBeInTheDocument();
      expect(screen.getByText('Worker boot failed')).toBeInTheDocument();

      // Recover via /debug link (pathname transition resets boundary)
      shouldCrashWorker = false;
      fireEvent.click(screen.getByRole('link', { name: /Diagnostic Logs/i }));
      expect(await screen.findByRole('heading', { name: /Diagnostic Terminal/i })).toBeInTheDocument();
      expect(window.location.pathname).toBe('/debug');
      unmount();

      // Recover via Clear Local Cache on same route ('/')
      shouldCrashWorker = true;
      window.history.replaceState(null, '', '/');
      const wipeView = render(<App />);
      expect(screen.getByText('Unexpected Application Error')).toBeInTheDocument();

      shouldCrashWorker = false;
      fireEvent.click(screen.getByRole('button', { name: /Clear Local Cache/i }));
      await waitFor(() => {
        expect(useConfirmStore.getState().pending?.title).toBe('Wipe Local Browser Data');
      });
      await act(async () => {
        useConfirmStore.getState().respond(true);
      });

      expect(await screen.findByRole('heading', { name: /^Fleet Overview$/i })).toBeInTheDocument();
      expect(clearAuthSpy).toHaveBeenCalledTimes(1);
      wipeView.unmount();
    } finally {
      clearAuthSpy.mockRestore();
      consoleErrorSpy.mockRestore();
    }
  });

  it('keeps worker disabled and eve-log-store empty across a Demo-Mode wipe in App', async () => {
    vi.useFakeTimers();
    const clearAuthSpy = vi.spyOn(AuthRepository, 'clearAuthDictionary').mockResolvedValue();
    localStorage.setItem('eve_mock_mode', 'true');

    window.history.replaceState(null, '', '/settings');
    const { unmount } = render(<App />);

    expect(useSettingsStore.getState().isMockMode).toBe(true);
    vi.mocked(useEsiWorkerManager).mockClear();

    const wipeButton = screen.getByRole('button', { name: /Wipe All Local Browser Data/i });
    fireEvent.click(wipeButton);
    expect(useConfirmStore.getState().pending?.title).toBe('Wipe Local Browser Data');

    await act(async () => {
      useConfirmStore.getState().respond(true);
      await Promise.resolve();
      await Promise.resolve();
    });

    act(() => {
      vi.advanceTimersByTime(5000);
    });

    const lastWorkerEnableArg = vi.mocked(useEsiWorkerManager).mock.calls.at(-1)?.[0];
    expect(lastWorkerEnableArg).toBe(false);
    expect(useLogStore.getState().logs).toEqual([]);
    expect(localStorage.getItem('eve-log-store')).toBeNull();

    // Cross-tab sign-in in another tab clears wiped-idle and re-enables useEsiWorkerManager so subscribe precedes start
    vi.mocked(useEsiWorkerManager).mockClear();
    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: 'clonebay-storage',
          newValue: JSON.stringify({
            state: {
              characters: {
                '2119999999': {
                  name: 'Cross-Tab Pilot',
                  skills: 'Offline',
                  pi: 'Offline',
                  industry: 'Offline',
                  walletStatus: 'Offline',
                  mailStatus: 'Offline',
                  cloneStatus: 'Offline',
                  locationStatus: 'Offline',
                  structureStatus: 'Offline',
                  warStatus: 'Offline',
                },
              },
              lastPolled: 1700000100000,
            },
            version: 0,
            isMockMode: false,
          }),
          storageArea: window.localStorage,
        })
      );
    });
    expect(vi.mocked(useEsiWorkerManager).mock.calls.at(-1)?.[0]).toBe(true);

    clearAuthSpy.mockRestore();
    unmount();
  });
});
