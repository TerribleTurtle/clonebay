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

  it('renders live-cockpit preview onboarding dock, 24h/72h timeline, action queue, and docked inspector without storage writes', async () => {
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');
    const toggleSpy = vi.spyOn(CharacterService, 'toggleMockMode').mockResolvedValue();

    render(
      <CockpitShell enableWorker={false}>
        <OpsDeskView />
      </CockpitShell>
    );

    expect(screen.getByRole('heading', { level: 1, name: /^Ops Desk$/i })).toBeInTheDocument();
    expect(screen.getByText(/6-Pilot Demo Fleet Loaded In Memory/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Connect with EVE SSO/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Zero-Backend Proof/i })).toHaveAttribute('href', '/trust');

    expect(screen.getByRole('heading', { level: 2, name: /Expiry Timeline/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /Action Needed Now/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /Next 4 Hours/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /Nominal Fleet/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Run Live Demo Worker/i }));
    await waitFor(() => {
      expect(toggleSpy).toHaveBeenCalledWith(false);
    });

    expect(setItemSpy).not.toHaveBeenCalled();
    setItemSpy.mockRestore();
    toggleSpy.mockRestore();
  });

  it('hides OnboardingDock and displays Re-Auth notice when live pilots have expired OAuth', () => {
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

    expect(screen.queryByText(/6-Pilot Demo Fleet Loaded In Memory/i)).not.toBeInTheDocument();
    expect(screen.getByText(/1 pilot needs EVE SSO Re-Auth/i)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Re-Auth Expired Live Pilot/i })).toHaveAttribute(
      'href',
      '/auth/login?characterId=2110000001'
    );
  });
});
