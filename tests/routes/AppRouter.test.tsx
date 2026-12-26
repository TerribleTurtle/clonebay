// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../../src/App';
import { AppErrorBoundary } from '../../src/components/AppErrorBoundary';
import { AuthService } from '../../src/services/AuthService';

vi.mock('../../src/hooks/useEsiWorkerManager', () => ({
  useEsiWorkerManager: vi.fn(),
}));

describe('App SPA client routing, trailing slashes, metadata & zodCspConfig boot order', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.replaceState(null, '', '/');
  });

  afterEach(() => {
    window.history.replaceState(null, '', '/');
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
        heading: /Track skill queues, PI, and industry/i,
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
});
