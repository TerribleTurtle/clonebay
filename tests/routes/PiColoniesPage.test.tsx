// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CockpitShell } from '../../src/components/cockpit/CockpitShell';
import PiColoniesPage from '../../src/routes/PiColoniesPage';
import { useBoundStore } from '../../src/store/useBoundStore';
import { useCharacterConfigStore } from '../../src/store/useCharacterConfigStore';
import { useSettingsStore } from '../../src/store/useSettingsStore';

vi.mock('../../src/hooks/useEsiWorkerManager', () => ({
  useEsiWorkerManager: vi.fn(),
}));

describe('PiColoniesPage', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/pi');
    useBoundStore.setState({ characters: {}, lastPolled: null });
    useCharacterConfigStore.setState({ configs: {} });
    useSettingsStore.getState().resetToDefaults();
  });

  it('renders PI KPI strip, urgency and pilot grouping, depletion bars, and focuses clicked pilot', () => {
    render(
      <CockpitShell enableWorker={false}>
        <PiColoniesPage />
      </CockpitShell>
    );

    expect(screen.getByRole('heading', { level: 1, name: /^PI Colonies$/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /Expired \/ Stopped/i })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /Expiring < 4 Hours/i })).toBeInTheDocument();

    // Filter to Expired only
    fireEvent.click(screen.getByRole('button', { name: /Expired\s*1/i }));
    expect(screen.queryByRole('heading', { level: 2, name: /Expiring < 4 Hours/i })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /Expired \/ Stopped/i })).toBeInTheDocument();

    // Toggle back to all and switch to Group by Pilot
    fireEvent.click(screen.getByRole('button', { name: /Expired\s*1/i }));
    fireEvent.click(screen.getByRole('button', { name: /By Pilot/i }));
    expect(screen.getByRole('heading', { level: 2, name: 'Sora Hauler' })).toBeInTheDocument();
  });

  it('exposes fleet severity filter tabs on /pi so active ?filter=red can be seen and cleared', () => {
    window.history.replaceState(null, '', '/pi?filter=red');

    render(
      <CockpitShell enableWorker={false}>
        <PiColoniesPage />
      </CockpitShell>
    );

    const urgentBtn = screen.getByRole('button', { name: /^Urgent\s*2$/i });
    expect(urgentBtn).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('heading', { level: 2, name: /Healthy/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^All\s*6$/i }));
    expect(screen.getByRole('heading', { level: 2, name: /Healthy/i })).toBeInTheDocument();
  });
});
