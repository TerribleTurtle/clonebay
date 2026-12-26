// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CockpitShell } from '../../../src/components/cockpit/CockpitShell';
import { OpsDeskView } from '../../../src/components/cockpit/OpsDeskView';
import { CharacterService } from '../../../src/services/CharacterService';
import { DEFAULT_OFFLINE_STATUS } from '../../../src/store/slices/types';
import { useBoundStore } from '../../../src/store/useBoundStore';
import { useCharacterConfigStore } from '../../../src/store/useCharacterConfigStore';
import { useSettingsStore } from '../../../src/store/useSettingsStore';

vi.mock('../../../src/hooks/useEsiWorkerManager', () => ({
  useEsiWorkerManager: vi.fn(),
}));

describe('OpsDeskView', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    useBoundStore.setState({ characters: {}, lastPolled: null });
    useCharacterConfigStore.setState({ configs: {} });
    useSettingsStore.getState().resetToDefaults();
  });

  it('renders glanceable pilot cards with drawer closed by default and opens slide-over details on click', async () => {
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');
    const toggleSpy = vi.spyOn(CharacterService, 'toggleMockMode').mockResolvedValue();

    render(
      <CockpitShell enableWorker={false}>
        <OpsDeskView />
      </CockpitShell>
    );

    expect(screen.getByRole('heading', { level: 1, name: /^Fleet Overview$/i })).toBeInTheDocument();
    expect(screen.getByText(/Previewing 6 demo pilots/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Zero-backend proof/i })).toHaveAttribute('href', '/trust');

    // Level 1 cards visible, Level 2 drawer closed by default
    expect(screen.getByRole('heading', { level: 2, name: 'Kestrel Scout' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Vex Industrial' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /^Timers$/i })).not.toBeInTheDocument();

    // Clicking a card opens Level 2 Slide-Over Drawer
    fireEvent.click(screen.getByRole('button', { name: /Kestrel Scout/i }));
    expect(screen.getByRole('tab', { name: /^Timers$/i })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('heading', { level: 3, name: /^Active Alerts$/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: /^Live Timers$/i })).toBeInTheDocument();

    // Closing drawer returns to clean card grid
    fireEvent.click(screen.getByRole('button', { name: /Close pilot details/i }));
    expect(screen.queryByRole('tab', { name: /^Timers$/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Run live demo/i }));
    await waitFor(() => {
      expect(toggleSpy).toHaveBeenCalledWith(false);
    });

    expect(setItemSpy).not.toHaveBeenCalled();
    setItemSpy.mockRestore();
    toggleSpy.mockRestore();
  });

  it('hides preview strip and displays Re-Auth notice when live pilots have expired OAuth', () => {
    useBoundStore.getState().updateCharacterStatus('2110000001', {
      ...DEFAULT_OFFLINE_STATUS,
      name: 'Expired Live Pilot',
      authExpired: true,
      skills: 'Offline',
      pi: 'Offline',
      industry: 'Offline',
    });

    render(
      <CockpitShell enableWorker={false}>
        <OpsDeskView />
      </CockpitShell>
    );

    expect(screen.queryByText(/Previewing 6 demo pilots/i)).not.toBeInTheDocument();
    expect(screen.getByText(/1 pilot needs EVE SSO Re-Auth/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Re-Auth Expired Live Pilot/i })).toHaveAttribute(
      'href',
      '/auth/login?characterId=2110000001'
    );
  });
});
