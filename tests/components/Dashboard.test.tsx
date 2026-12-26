import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { Dashboard } from '../../src/components/Dashboard';
import { TooltipProvider } from '../../src/components/ui/tooltip';
import { useToastStore } from '../../src/hooks/use-toast';
import { SettingsRepository } from '../../src/repositories/SettingsRepository';
import { CharacterService } from '../../src/services/CharacterService';
import { useBoundStore, DEFAULT_OFFLINE_STATUS } from '../../src/store/useBoundStore';
import { useSettingsStore } from '../../src/store/useSettingsStore';
import { logger } from '../../src/utils/logger';

const mockPush = vi.fn();
const mockReplace = vi.fn();
const EMPTY_PARAMS = new URLSearchParams();

vi.mock('../../src/lib/navigation', () => ({
  useAppRouter: () => ({ push: mockPush, replace: mockReplace }),
  useQueryParams: () => EMPTY_PARAMS,
  Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock('../../src/hooks/useEsiWorkerManager', () => ({
  useEsiWorkerManager: vi.fn(),
}));

vi.mock('../../src/utils/logger', () => ({
  logger: {
    error: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
  },
}));

const renderDashboard = () =>
  render(
    <TooltipProvider delayDuration={200}>
      <Dashboard />
    </TooltipProvider>
  );

describe('Dashboard', () => {
  const originalLocation = window.location;
  const originalTitle = document.title;

  beforeEach(() => {
    vi.resetAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    useToastStore.setState({ toasts: [] });
    useSettingsStore.getState().resetToDefaults();
    useBoundStore.setState({ characters: {}, lastPolled: null });

    Object.defineProperty(window, 'location', {
      configurable: true,
      value: { reload: vi.fn() },
    });
  });

  afterEach(() => {
    useBoundStore.setState({ characters: {}, lastPolled: null });
    useSettingsStore.getState().resetToDefaults();
    document.title = originalTitle;
    Object.defineProperty(window, 'location', {
      configurable: true,
      value: originalLocation,
    });
    localStorage.clear();
  });

  it('renders onboarding hero with Try Demo Fleet when no pilots are connected', () => {
    renderDashboard();
    expect(
      screen.getByRole('heading', { level: 1, name: /Track skill queues, PI, and industry/i })
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Connect EVE Character/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Try Demo Fleet/i })).toBeInTheDocument();
  });

  it('renders characters sorted alert-first with interactive status filters, search, and (N!) tab badge', () => {
    useBoundStore.getState().updateCharacterStatus('char-green', {
      ...DEFAULT_OFFLINE_STATUS,
      name: 'Alice Green',
      locationName: 'Amarr',
      skills: 'Green',
      pi: 'Green',
      industry: 'Green',
      isk: 1_500_000_000,
    });
    useBoundStore.getState().updateCharacterStatus('char-red', {
      ...DEFAULT_OFFLINE_STATUS,
      name: 'Zara Red',
      locationName: 'Jita',
      skills: 'Red',
      pi: 'Green',
      industry: 'Green',
      isk: 50_000_000,
    });

    const { unmount } = renderDashboard();

    const headings = screen.getAllByRole('heading', { level: 2 });
    expect(headings.map((h) => h.textContent)).toEqual(['Zara Red', 'Alice Green']);
    expect(screen.getByRole('button', { name: /1 Red/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /1 Green/i })).toBeInTheDocument();
    expect(screen.getByText('1.55B')).toBeInTheDocument();
    expect(document.title).toBe('(1!) Clone Bay');

    // Interactive Red filter hides nominal Green pilot
    fireEvent.click(screen.getByRole('button', { name: /1 Red/i }));
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Zara Red',
    ]);

    // Clear restores all pilots
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(2);

    // Search filters by system or name
    fireEvent.change(screen.getByRole('searchbox', { name: 'Search pilots' }), {
      target: { value: 'amarr' },
    });
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual([
      'Alice Green',
    ]);

    unmount();
    expect(document.title).toBe('Clone Bay | Unofficial Multibox Command Center');
  });

  it('switches between Cards and Table views, triggers Refresh Now, and opens Pilot Detail Drawer from Next Up or Inspect', () => {
    const refreshSpy = vi.spyOn(CharacterService, 'refreshFleet').mockImplementation(() => {});
    useBoundStore.getState().updateCharacterStatus('char-1', {
      ...DEFAULT_OFFLINE_STATUS,
      name: 'Table Pilot',
      skills: 'Green',
      pi: 'Green',
      industry: 'Green',
      isk: 900_000_000,
      piTimers: [
        {
          planetId: 40000001,
          planetName: 'Jita I',
          systemName: 'Jita',
          expiresAt: Date.now() + 3_600_000,
          status: 'Yellow',
        },
      ],
    });

    renderDashboard();
    fireEvent.click(screen.getByRole('button', { name: 'Refresh Now' }));
    expect(refreshSpy).toHaveBeenCalledTimes(1);

    // Next Up ticker opens drawer directly
    fireEvent.click(screen.getByRole('button', { name: /Next Up.*Table Pilot/i }));
    expect(screen.getByRole('button', { name: /Close pilot details/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Close pilot details/i }));

    fireEvent.click(screen.getByRole('button', { name: 'Table' }));
    expect(screen.getByRole('region', { name: /Compact fleet telemetry table/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Triage' })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: /^Inspect$/i }));
    expect(screen.getByRole('heading', { level: 2, name: 'Table Pilot' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Close pilot details/i }));
    expect(screen.queryByRole('button', { name: /Close pilot details/i })).not.toBeInTheDocument();
  });

  it('toggles Demo Fleet in-place without reloading the page', async () => {
    renderDashboard();
    const btn = screen.getByRole('button', { name: /Try Demo Fleet/i });
    fireEvent.click(btn);

    await waitFor(() => {
      expect(SettingsRepository.getMockMode()).toBe(true);
      expect(useSettingsStore.getState().isMockMode).toBe(true);
    });
    expect(useBoundStore.getState().characters).toEqual({});
    expect(window.location.reload).not.toHaveBeenCalled();
  });

  it('delegates setMockMode solely to CharacterService.toggleMockMode without duplicate update', async () => {
    const toggleSpy = vi.spyOn(CharacterService, 'toggleMockMode').mockResolvedValue(undefined);
    const setMockModeSpy = vi.spyOn(useSettingsStore.getState(), 'setMockMode');

    renderDashboard();
    fireEvent.click(screen.getByRole('button', { name: /Try Demo Fleet/i }));

    await waitFor(() => {
      expect(toggleSpy).toHaveBeenCalledWith(false);
    });
    expect(setMockModeSpy).not.toHaveBeenCalled();
  });

  it('logs async toggleMockMode failures via logger.error without unhandled rejection', async () => {
    const toggleError = new Error('Mock toggle IDB failure');
    vi.spyOn(CharacterService, 'toggleMockMode').mockRejectedValue(toggleError);
    const unhandledListener = vi.fn();
    process.on('unhandledRejection', unhandledListener);

    try {
      renderDashboard();
      fireEvent.click(screen.getByRole('button', { name: /Try Demo Fleet/i }));

      await waitFor(() => {
        expect(logger.error).toHaveBeenCalledWith(
          '[Dashboard] Failed to toggle mock mode:',
          toggleError
        );
      });
      expect(unhandledListener).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unhandledListener);
    }
  });

  it('renders multi-alt Re-Auth banner with per-pilot links and Switch Account guidance when sessions expire', () => {
    useBoundStore.getState().updateCharacterStatus('char-a', {
      ...DEFAULT_OFFLINE_STATUS,
      name: 'Pilot Alpha',
      authExpired: true,
    });
    useBoundStore.getState().updateCharacterStatus('char-b', {
      ...DEFAULT_OFFLINE_STATUS,
      name: 'Pilot Beta',
      authExpired: true,
    });

    renderDashboard();

    const banner = screen.getByRole('region', { name: /Pilots requiring re-authentication/i });
    expect(banner).toHaveTextContent(/2 pilots need EVE SSO Re-Auth/i);
    expect(banner).toHaveTextContent(/Switch Account/i);
    expect(within(banner).getByRole('link', { name: 'Re-Auth Pilot Alpha' })).toHaveAttribute(
      'href',
      '/auth/login?characterId=char-a'
    );
    expect(within(banner).getByRole('link', { name: 'Re-Auth Pilot Beta' })).toHaveAttribute(
      'href',
      '/auth/login?characterId=char-b'
    );
  });

  it('consumes one-shot auth feedback from sessionStorage on mount and surfaces a toast', () => {
    sessionStorage.setItem(
      'oauth_auth_feedback',
      JSON.stringify({
        type: 'warning',
        title: 'Authorized Pilot Alpha',
        description: 'Pilot Beta still needs Re-Auth.',
      })
    );

    renderDashboard();

    expect(sessionStorage.getItem('oauth_auth_feedback')).toBeNull();
    const toasts = useToastStore.getState().toasts;
    expect(toasts).toHaveLength(1);
    expect(toasts[0]).toMatchObject({
      type: 'warning',
      title: 'Authorized Pilot Alpha',
      description: 'Pilot Beta still needs Re-Auth.',
    });
  });
});
