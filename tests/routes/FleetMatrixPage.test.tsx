// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CockpitShell } from '../../src/components/cockpit/CockpitShell';
import FleetMatrixPage from '../../src/routes/FleetMatrixPage';
import { DEFAULT_OFFLINE_STATUS } from '../../src/store/slices/types';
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

  it('renders dense fleet matrix in preview mode without writing sort/density to persistent store', () => {
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');
    render(
      <CockpitShell enableWorker={false}>
        <FleetMatrixPage />
      </CockpitShell>
    );

    expect(screen.getByRole('heading', { level: 1, name: /^Fleet Matrix$/i })).toBeInTheDocument();
    expect(screen.getByText('6 pilots visible')).toBeInTheDocument();
    expect(screen.getByText('PI / Indy')).toBeInTheDocument();
    expect(screen.getByText('Epithal')).toBeInTheDocument();

    const iskSortBtn = screen.getAllByRole('button', { name: /^ISK$/i })[0]!;
    fireEvent.click(iskSortBtn);
    expect(iskSortBtn).toHaveAttribute('aria-pressed', 'true');
    expect(useSettingsStore.getState().sortBy).toBe('alerts');

    const expandedBtn = screen.getByRole('button', { name: /^expanded$/i });
    fireEvent.click(expandedBtn);
    expect(expandedBtn).toHaveAttribute('aria-pressed', 'true');
    expect(useSettingsStore.getState().tableDensity).toBe('triage');
    expect(setItemSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Omega Prime' }));
    expect(screen.getAllByText('Omega Prime').length).toBeGreaterThan(1);
    setItemSpy.mockRestore();
  });

  it('persists sort and density selections to useSettingsStore in live mode', () => {
    useBoundStore.getState().updateCharacterStatus('1001', {
      ...DEFAULT_OFFLINE_STATUS,
      name: 'Live Pilot',
      isk: 1_000_000_000,
      skills: 'Green',
      pi: 'Green',
      industry: 'Green',
      walletStatus: 'Green',
    });

    render(
      <CockpitShell enableWorker={false}>
        <FleetMatrixPage />
      </CockpitShell>
    );

    fireEvent.click(screen.getAllByRole('button', { name: /^ISK$/i })[0]!);
    expect(useSettingsStore.getState().sortBy).toBe('isk');

    fireEvent.click(screen.getByRole('button', { name: /^expanded$/i }));
    expect(useSettingsStore.getState().tableDensity).toBe('expanded');
  });
});
