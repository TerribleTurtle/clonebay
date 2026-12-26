import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { CharacterCard } from '../../src/components/CharacterCard';
import { TooltipProvider } from '../../src/components/ui/tooltip';
import { useBoundStore } from '../../src/store/useBoundStore';
import { useCharacterConfigStore } from '../../src/store/useCharacterConfigStore';
import { useSettingsStore } from '../../src/store/useSettingsStore';

const renderCard = (ui: React.ReactElement) =>
  render(<TooltipProvider delayDuration={200}>{ui}</TooltipProvider>);

describe('CharacterCard', () => {
  beforeEach(() => {
    localStorage.clear();
    useBoundStore.setState({ characters: {}, lastPolled: null });
    useBoundStore.getState().updateCharacterStatus('char-1', {
      name: 'Test Pilot',
      locationName: 'Jita IV - Moon 4',
      isk: 1_500_000_000,
      totalSp: 5_000_000,
      unallocatedSp: 100_000,
      clones: {
        jump_clones: [{ jump_clone_id: 1, location_id: 123, location_type: 'station', implants: [1, 2] }],
      },
      fatigue: { jump_fatigue_expire_date: new Date('2026-06-05T00:00:00Z').toISOString() },
      transactions: { count: 5 },
      mail: { total_unread_count: 2 },
      contracts: { count: 3 },
      marketOrders: { count: 10 },
      ship: { ship_item_id: 1, ship_name: 'Epithal', ship_type_id: 657 },
      skills: 'Green',
      industry: 'Yellow',
      pi: 'Red',
      walletStatus: 'Green',
      locationStatus: 'Green',
      mailStatus: 'Yellow',
      cloneStatus: 'Green',
    });
  });

  afterEach(() => {
    useBoundStore.setState({ characters: {}, lastPolled: null });
    useSettingsStore.getState().resetToDefaults();
    useCharacterConfigStore.setState({ configs: {} });
    localStorage.clear();
  });

  it('renders character telemetry without corner settings/delete traps and uses neutral bone-ivory ISK/SP', () => {
    renderCard(<CharacterCard characterId="char-1" onInspect={vi.fn()} />);

    expect(screen.getByRole('heading', { name: 'Test Pilot' })).toBeInTheDocument();
    expect(screen.getByText('Jita IV - Moon 4')).toBeInTheDocument();

    const iskEl = screen.getByLabelText('ISK: 1,500,000,000');
    expect(iskEl).toHaveClass('text-ink-primary');
    const spEl = screen.getByLabelText('Total SP: 5,100,000');
    expect(spEl).toHaveClass('text-ink-primary');

    expect(screen.getByText('Epithal')).toBeInTheDocument();
    expect(screen.queryByTitle('Settings')).not.toBeInTheDocument();
    expect(screen.queryByTitle('Remove Character')).not.toBeInTheDocument();

    expect(screen.getByRole('button', { name: /\bINDY\b/ })).toHaveClass('text-status-yellow');
    expect(screen.getByRole('button', { name: /\bPI\b/ })).toHaveClass('text-status-red');
  });

  it('renders SP context tooltip when spContext is present', () => {
    vi.useFakeTimers();
    useBoundStore.getState().updateCharacterStatus('char-1', {
      spContext: { current: 5_000_000, unallocated: 100_000, ratePerHour: 2250 },
    });

    renderCard(<CharacterCard characterId="char-1" />);
    const spBtn = screen.getByRole('button', { name: /Total SP/i });
    act(() => {
      fireEvent.pointerMove(spBtn);
      vi.advanceTimersByTime(300);
    });

    expect(screen.getAllByText(/Unallocated: 100,000 SP/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Rate: 2,250 SP\/hr/).length).toBeGreaterThan(0);
    vi.useRealTimers();
  });

  it('renders null if character does not exist', () => {
    const { container } = renderCard(<CharacterCard characterId="char-2" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders OAuth Session Expired alert and Re-Auth link when authExpired is true', () => {
    useBoundStore.getState().updateCharacterStatus('char-1', {
      authExpired: true,
      skills: 'Offline',
      mailStatus: 'Offline',
    });

    renderCard(<CharacterCard characterId="char-1" />);

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(/OAuth Session Expired/i);
    expect(alert).toHaveTextContent(/Cached data is stale/i);
    const reauthLink = screen.getByRole('link', { name: /Re-Auth/i });
    expect(reauthLink).toHaveAttribute('href', '/auth/login?characterId=char-1');
  });

  it('renders external portrait img only for numeric IDs in Live Mode and local fallback in Mock Mode or non-numeric IDs', () => {
    useBoundStore.getState().updateCharacterStatus('2112345678', {
      name: 'Numeric Pilot',
      skills: 'Green',
      industry: 'Green',
      pi: 'Green',
      walletStatus: 'Green',
      locationStatus: 'Green',
      mailStatus: 'Green',
      cloneStatus: 'Green',
    });

    const { container: nonNumericContainer, unmount: unmountNonNumeric } = renderCard(
      <CharacterCard characterId="char-1" />
    );
    expect(nonNumericContainer.querySelector('img')).toBeNull();
    expect(screen.getByRole('img', { name: 'Test Pilot portrait' })).toBeInTheDocument();
    unmountNonNumeric();

    useSettingsStore.getState().setMockMode(false);
    const { container: liveContainer, unmount: unmountLive } = renderCard(
      <CharacterCard characterId="2112345678" />
    );
    const img = liveContainer.querySelector('img');
    expect(img).not.toBeNull();
    expect(img).toHaveAttribute(
      'src',
      'https://images.evetech.net/characters/2112345678/portrait?size=128'
    );
    expect(img).toHaveAttribute('width', '80');
    expect(img).toHaveAttribute('height', '80');
    unmountLive();

    useSettingsStore.getState().setMockMode(true);
    const { container: mockContainer } = renderCard(<CharacterCard characterId="2112345678" />);
    expect(mockContainer.querySelector('img')).toBeNull();
    expect(screen.getByRole('img', { name: 'Numeric Pilot portrait' })).toBeInTheDocument();
  });

  it('reads visibility config using string characterId key for non-numeric IDs', () => {
    useCharacterConfigStore.getState().setVisibility('char-1', 'trackSkills', false);

    renderCard(<CharacterCard characterId="char-1" />);
    expect(screen.queryByRole('button', { name: /\bSKILL\b/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /\bPI\b/ })).toBeInTheDocument();
  });

  it('displays inline urgent alerts, clickable overflow count, and triggers onInspect when Inspect is clicked', () => {
    const onInspect = vi.fn();
    useBoundStore.getState().updateCharacterStatus('char-1', {
      isk: 18_000_000,
      pi: 'Red',
      piContext: { alerts: ['Jita - Planet I: Extractor expired'] },
      industry: 'Yellow',
      indyContext: { alerts: ['Job finishing in 2h'] },
      grantedScopes: ['esi-skills.read_skillqueue.v1'],
    });

    renderCard(<CharacterCard characterId="char-1" onInspect={onInspect} />);
    expect(screen.getByText('Jita - Planet I: Extractor expired')).toBeInTheDocument();
    expect(screen.getByText('2 locked')).toBeInTheDocument();
    expect(screen.getByLabelText('ISK: 18,000,000')).toHaveClass('text-status-red');

    fireEvent.click(screen.getByRole('button', { name: /\+1 more urgent alert/i }));
    expect(onInspect).toHaveBeenCalledWith('char-1');

    fireEvent.click(screen.getByRole('button', { name: 'Inspect' }));
    expect(onInspect).toHaveBeenCalledTimes(2);
  });
});
