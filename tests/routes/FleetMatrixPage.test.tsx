// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CockpitShell } from '../../src/components/cockpit/CockpitShell';
import FleetMatrixPage from '../../src/routes/FleetMatrixPage';
import { useBoundStore } from '../../src/store/useBoundStore';
import { useCharacterConfigStore } from '../../src/store/useCharacterConfigStore';
import { useSettingsStore } from '../../src/store/useSettingsStore';

vi.mock('../../src/hooks/useEsiWorkerManager', () => ({
  useEsiWorkerManager: vi.fn(),
}));

describe('FleetMatrixPage', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/fleet');
    useBoundStore.setState({ characters: {}, lastPolled: null });
    useCharacterConfigStore.setState({ configs: {} });
    useSettingsStore.getState().resetToDefaults();
  });

  it('renders dense fleet matrix with role tags, ship/system, clones, fatigue, sort/density controls, and docked inspector', () => {
    render(
      <CockpitShell enableWorker={false}>
        <FleetMatrixPage />
      </CockpitShell>
    );

    expect(screen.getByRole('heading', { level: 1, name: /^Fleet Matrix$/i })).toBeInTheDocument();
    expect(screen.getByText('6 pilots visible')).toBeInTheDocument();
    expect(screen.getByText('PI / Indy')).toBeInTheDocument();
    expect(screen.getByText('Epithal')).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: /^ISK$/i })[0]!);
    expect(useSettingsStore.getState().sortBy).toBe('isk');

    fireEvent.click(screen.getByRole('button', { name: /^expanded$/i }));
    expect(useSettingsStore.getState().tableDensity).toBe('expanded');

    fireEvent.click(screen.getByRole('button', { name: 'Omega Prime' }));
    expect(screen.getAllByText('Omega Prime').length).toBeGreaterThan(1);
  });
});
