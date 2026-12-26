import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { CharacterCard } from '../../src/components/CharacterCard';

// Mock zustand store and logger
vi.mock('../../src/utils/logger', () => ({
  logger: {
    error: vi.fn(),
  },
}));



import { useBoundStore } from '../../src/store/useBoundStore';
import { useCharacterConfigStore } from '../../src/store/useCharacterConfigStore';
import { useSettingsStore } from '../../src/store/useSettingsStore';
import { logger } from '../../src/utils/logger';

describe('CharacterCard', () => {
  let mockRemoveAndReload: import('vitest').Mock;
  
  beforeEach(() => {
    mockRemoveAndReload = vi.fn();
    
    localStorage.clear();
    useBoundStore.setState({ characters: {}, lastPolled: null });
    useBoundStore.getState().updateCharacterStatus('char-1', {
      name: 'Test Pilot',
      locationName: 'Jita IV - Moon 4',
      isk: 1000000,
      totalSp: 5000000,
      unallocatedSp: 100000,
      clones: { jump_clones: [{ jump_clone_id: 1, location_id: 123, location_type: 'station', implants: [1, 2] }] },
      fatigue: { jump_fatigue_expire_date: new Date('2026-06-05T00:00:00Z').toISOString() },
      transactions: { count: 5 },
      mail: { total_unread_count: 2 },
      contracts: { count: 3 },
      marketOrders: { count: 10 },
      ship: { ship_item_id: 1, ship_name: 'Test Ship', ship_type_id: 123 },
      skills: 'Green',
      industry: 'Yellow',
      pi: 'Red',
      walletStatus: 'Green',
      locationStatus: 'Green',
      mailStatus: 'Yellow',
      cloneStatus: 'Green'
    });
  });

  afterEach(() => {
    useBoundStore.setState({ characters: {}, lastPolled: null });
    useSettingsStore.getState().resetToDefaults();
    useCharacterConfigStore.setState({ configs: {} });
    localStorage.clear();
  });

  it('renders character details correctly and applies correct styles', () => {
    render(<CharacterCard characterId="char-1" />);
    
    expect(screen.getByRole('heading', { name: 'Test Pilot' })).toBeInTheDocument();
    expect(screen.getByText('[Jita IV - Moon 4]')).toBeInTheDocument();
    
    // Test that the exact numbers match what's rendered
    expect(screen.getByLabelText('ISK: 1,000,000')).toBeInTheDocument();
    expect(screen.getByLabelText('Total SP: 5,100,000')).toBeInTheDocument();
    
    expect(screen.getByText('Test Ship')).toBeInTheDocument();

    // Verify Red/Yellow styles actually apply
    const skillLabel = screen.getByText('SKILL');
    expect(skillLabel.closest('div')).toHaveClass('text-status-green');

    const indyLabel = screen.getByText('INDY');
    expect(indyLabel.closest('div')).toHaveClass('text-status-yellow');

    const piLabel = screen.getByText('PI');
    expect(piLabel.closest('div')).toHaveClass('text-status-red');

    // Verify UI/UX layout improvements
    const heading = screen.getByRole('heading', { name: 'Test Pilot' });
    expect(heading).toHaveClass('pr-24', 'truncate');

    expect(screen.getByTitle('Settings')).toHaveClass('text-zinc-400');
    expect(screen.getByTitle('Remove Character')).toHaveClass('text-zinc-400');
    expect(screen.getByText('[Jita IV - Moon 4]')).toHaveClass('max-w-full', 'truncate');
  });

  it('passes characterName to CharacterSettingsDialog when opened', () => {
    render(<CharacterCard characterId="char-1" />);
    const settingsBtn = screen.getByTitle('Settings');
    fireEvent.click(settingsBtn);

    expect(screen.getByRole('heading', { name: /Settings \/\/ Test Pilot/i })).toBeInTheDocument();
  });

  it('renders SP context tooltip when spContext is present', () => {
    vi.useFakeTimers();
    useBoundStore.getState().updateCharacterStatus('char-1', {
      name: 'Test Pilot',
      locationName: 'Jita IV - Moon 4',
      isk: 1000000,
      totalSp: 5000000,
      unallocatedSp: 100000,
      spContext: { current: 5000000, unallocated: 100000, ratePerHour: 2250 },
      clones: { jump_clones: [] },
      skills: 'Green',
      industry: 'Green',
      pi: 'Green',
      walletStatus: 'Green',
      locationStatus: 'Green',
      mailStatus: 'Green',
      cloneStatus: 'Green'
    });

    render(<CharacterCard characterId="char-1" />);
    const spRow = screen.getByLabelText('Total SP: 5,100,000').closest('span')!;
    act(() => {
      fireEvent.pointerMove(spRow);
      vi.advanceTimersByTime(300);
    });

    expect(screen.getAllByText(/Unallocated: 100,000 SP/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Rate: 2,250 SP\/hr/).length).toBeGreaterThan(0);
    vi.useRealTimers();
  });

  it('calls onRemove when remove button is clicked', async () => {
    render(<CharacterCard characterId="char-1" onRemove={mockRemoveAndReload} />);
    const removeBtn = screen.getByTitle('Remove Character');
    fireEvent.click(removeBtn);
    
    await waitFor(() => {
      expect(mockRemoveAndReload).toHaveBeenCalledWith('char-1');
    });
  });

  it('renders null if character does not exist', () => {
    const { container } = render(<CharacterCard characterId="char-2" />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders OAuth Session Expired alert and Re-Auth link when authExpired is true', () => {
    useBoundStore.getState().updateCharacterStatus('char-1', {
      authExpired: true,
      skills: 'Offline',
      mailStatus: 'Offline',
    });

    render(<CharacterCard characterId="char-1" />);

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(/OAuth Session Expired/i);
    expect(alert).toHaveTextContent(/Cached data is stale/i);
    const reauthLink = screen.getByRole('link', { name: /Re-Auth/i });
    expect(reauthLink).toHaveAttribute('href', '/auth/login?characterId=char-1');
  });

  it('does not render OAuth Session Expired alert when authExpired is false', () => {
    render(<CharacterCard characterId="char-1" />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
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

    // Non-numeric ID ('char-1') in Live Mode -> local fallback, no external img
    const { container: nonNumericContainer, unmount: unmountNonNumeric } = render(
      <CharacterCard characterId="char-1" />
    );
    expect(nonNumericContainer.querySelector('img')).toBeNull();
    expect(screen.getByRole('img', { name: 'Test Pilot portrait' })).toBeInTheDocument();
    unmountNonNumeric();

    // Numeric ID in Live Mode -> external CCP portrait img
    useSettingsStore.getState().setMockMode(false);
    const { container: liveContainer, unmount: unmountLive } = render(
      <CharacterCard characterId="2112345678" />
    );
    const img = liveContainer.querySelector('img');
    expect(img).not.toBeNull();
    expect(img).toHaveAttribute(
      'src',
      'https://images.evetech.net/characters/2112345678/portrait?size=128'
    );
    unmountLive();

    // Numeric ID in Mock Mode -> local fallback, no external img request
    useSettingsStore.getState().setMockMode(true);
    const { container: mockContainer } = render(<CharacterCard characterId="2112345678" />);
    expect(mockContainer.querySelector('img')).toBeNull();
    expect(screen.getByRole('img', { name: 'Numeric Pilot portrait' })).toBeInTheDocument();
  });

  it('reads visibility config using string characterId key for non-numeric IDs', () => {
    useCharacterConfigStore.getState().setVisibility('char-1', 'trackSkills', false);

    render(<CharacterCard characterId="char-1" />);
    expect(screen.queryByText('SKILL')).not.toBeInTheDocument();
    expect(screen.getByText('PI')).toBeInTheDocument();
  });

  it('awaits async onRemove rejection, logs via logger.error, and does not rethrow', async () => {
    const removalError = new Error('IDB delete failed');
    const rejectingRemove = vi.fn().mockRejectedValue(removalError);
    const unhandledListener = vi.fn();
    process.on('unhandledRejection', unhandledListener);

    try {
      render(<CharacterCard characterId="char-1" onRemove={rejectingRemove} />);
      fireEvent.click(screen.getByTitle('Remove Character'));

      await waitFor(() => {
        expect(logger.error).toHaveBeenCalledWith(
          '[CharacterCard] Failed to remove character char-1 from IDB:',
          removalError
        );
      });
      expect(unhandledListener).not.toHaveBeenCalled();
    } finally {
      process.off('unhandledRejection', unhandledListener);
    }
  });

  it('displays inline urgent alerts and triggers onInspect when Details is clicked', () => {
    const onInspect = vi.fn();
    useBoundStore.getState().updateCharacterStatus('char-1', {
      pi: 'Red',
      piContext: { alerts: ['Jita - Planet I: Extractor expired'] },
      industry: 'Yellow',
      indyContext: { alerts: ['Job finishing in 2h'] },
      grantedScopes: ['esi-skills.read_skillqueue.v1'],
    });

    render(<CharacterCard characterId="char-1" onInspect={onInspect} />);
    expect(screen.getByText('Jita - Planet I: Extractor expired')).toBeInTheDocument();
    expect(screen.getByText(/2 optional scope packs locked/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Details' }));
    expect(onInspect).toHaveBeenCalledWith('char-1');
  });
});

