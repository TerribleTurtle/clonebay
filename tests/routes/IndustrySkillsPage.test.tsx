// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CockpitShell } from '../../src/components/cockpit/CockpitShell';
import IndustrySkillsPage from '../../src/routes/IndustrySkillsPage';
import { useBoundStore } from '../../src/store/useBoundStore';
import { useCharacterConfigStore } from '../../src/store/useCharacterConfigStore';
import { useSettingsStore } from '../../src/store/useSettingsStore';

vi.mock('../../src/hooks/useEsiWorkerManager', () => ({
  useEsiWorkerManager: vi.fn(),
}));

describe('IndustrySkillsPage', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/industry');
    useBoundStore.setState({ characters: {}, lastPolled: null });
    useCharacterConfigStore.setState({ configs: {} });
    useSettingsStore.getState().resetToDefaults();
  });

  it('renders active industry jobs, idle slot alerts, fleet skill queues, SP/hr, and inspects pilot on click', () => {
    render(
      <CockpitShell enableWorker={false}>
        <IndustrySkillsPage />
      </CockpitShell>
    );

    expect(
      screen.getByRole('heading', { level: 1, name: /^Industry & Skills$/i })
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /Idle Industry Slots/i })).toBeInTheDocument();
    expect(screen.getByText(/5 empty manufacturing slots/i)).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: /Active Manufacturing & Research Jobs/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 2, name: /Fleet Skill Queues/i })
    ).toBeInTheDocument();
    expect(screen.getAllByText(/^Queue Paused$/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/SP\/hr fleet/i)).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: /Nyx Researcher/i })[0]!);
    expect(screen.getAllByText('Nyx Researcher').length).toBeGreaterThan(1);
  });

  it('exposes fleet severity filter tabs on /industry so active ?filter=red can be cleared', () => {
    window.history.replaceState(null, '', '/industry?filter=red');

    render(
      <CockpitShell enableWorker={false}>
        <IndustrySkillsPage />
      </CockpitShell>
    );

    expect(screen.getByRole('button', { name: /^Urgent\s*2$/i })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('button', { name: /Omega Prime/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^All\s*6$/i }));
    expect(screen.getAllByRole('button', { name: /Omega Prime/i }).length).toBeGreaterThan(0);
  });
});
