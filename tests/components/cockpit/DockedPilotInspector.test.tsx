// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CockpitProvider } from '../../../src/components/cockpit/CockpitContext';
import { CockpitShell } from '../../../src/components/cockpit/CockpitShell';
import { DockedPilotInspector } from '../../../src/components/cockpit/DockedPilotInspector';
import { OpsDeskView } from '../../../src/components/cockpit/OpsDeskView';
import { ConfirmDialogHost } from '../../../src/components/ui/ConfirmDialog';
import { CharacterService } from '../../../src/services/CharacterService';
import { DEFAULT_OFFLINE_STATUS } from '../../../src/store/slices/types';
import { useBoundStore } from '../../../src/store/useBoundStore';
import { useCharacterConfigStore } from '../../../src/store/useCharacterConfigStore';
import { useSettingsStore } from '../../../src/store/useSettingsStore';

vi.mock('../../../src/hooks/useEsiWorkerManager', () => ({
  useEsiWorkerManager: vi.fn(),
}));

describe('DockedPilotInspector', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    useBoundStore.setState({ characters: {}, lastPolled: null });
    useCharacterConfigStore.setState({ configs: {} });
    useSettingsStore.getState().resetToDefaults();
  });

  it('stays closed by default, opens on pilot card click, and persists Role/Note edits in Config tab', () => {
    useBoundStore.getState().updateMultipleCharacters({
      '1001': {
        ...DEFAULT_OFFLINE_STATUS,
        name: 'Alpha Pilot',
        isk: 900_000_000,
        totalSp: 42_000_000,
        skills: 'Green',
        pi: 'Green',
        industry: 'Green',
        walletStatus: 'Green',
        locationName: 'Jita',
      },
      '1002': {
        ...DEFAULT_OFFLINE_STATUS,
        name: 'Beta Pilot',
        isk: 500_000_000,
        totalSp: 22_000_000,
        skills: 'Red',
        pi: 'Green',
        industry: 'Green',
        walletStatus: 'Green',
        locationName: 'Amarr',
      },
    });

    render(
      <CockpitProvider enableWorker={false}>
        <OpsDeskView />
      </CockpitProvider>
    );

    expect(screen.queryByRole('tab', { name: /^Timers$/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Beta Pilot/i }));
    expect(screen.getByRole('tab', { name: /^Timers$/i })).toHaveAttribute('aria-selected', 'true');

    fireEvent.click(screen.getByRole('tab', { name: /^Config$/i }));
    const roleInput = screen.getByLabelText(/^Role$/i);
    fireEvent.change(roleInput, { target: { value: 'Cynosural Alt' } });
    fireEvent.blur(roleInput);

    const noteInput = screen.getByLabelText(/^Note$/i);
    fireEvent.change(noteInput, { target: { value: 'Keep liquid ozone in cargo.' } });
    fireEvent.blur(noteInput);

    expect(useCharacterConfigStore.getState().configs['1002']?.roleTag).toBe('Cynosural Alt');
    expect(useCharacterConfigStore.getState().configs['1002']?.note).toBe(
      'Keep liquid ozone in cargo.'
    );

    fireEvent.click(screen.getByRole('button', { name: /Next pilot/i }));
    expect(screen.getAllByText('Alpha Pilot').length).toBeGreaterThan(1);
  });

  it('switches Timers/Config/Scopes tabs and confirms pilot removal in live mode', async () => {
    const removeSpy = vi.spyOn(CharacterService, 'removeAndReload').mockResolvedValue();
    window.history.replaceState(null, '', '/?pilot=2001');
    useBoundStore.getState().updateCharacterStatus('2001', {
      ...DEFAULT_OFFLINE_STATUS,
      name: 'Removable Pilot',
      isk: 750_000_000,
      skills: 'Green',
      pi: 'Green',
      industry: 'Green',
      walletStatus: 'Green',
    });

    render(
      <>
        <CockpitProvider enableWorker={false}>
          <DockedPilotInspector />
        </CockpitProvider>
        <ConfirmDialogHost />
      </>
    );

    const scopesTab = screen.getByRole('tab', { name: /^Scopes$/i });
    fireEvent.click(scopesTab);
    expect(scopesTab).toHaveAttribute('aria-selected', 'true');

    const configTab = screen.getByRole('tab', { name: /^Config$/i });
    fireEvent.click(configTab);
    expect(configTab).toHaveAttribute('aria-selected', 'true');

    const removeBtn = screen.getByRole('button', { name: /^Remove Pilot$/i });
    fireEvent.click(removeBtn);

    const confirmHeading = await screen.findByText(/Remove Removable Pilot/i);
    expect(confirmHeading).toBeInTheDocument();

    const confirmButtons = screen.getAllByRole('button', { name: /^Remove Pilot$/i });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]!);

    await waitFor(() => {
      expect(removeSpy).toHaveBeenCalledWith('2001');
    });

    removeSpy.mockRestore();
  });

  it('keeps browser storage untouched when editing preview role tags in Config tab', () => {
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');
    window.history.replaceState(null, '', '/?pilot=90000002');

    render(
      <CockpitProvider enableWorker={false}>
        <DockedPilotInspector />
      </CockpitProvider>
    );

    fireEvent.click(screen.getByRole('tab', { name: /^Config$/i }));
    const roleInput = screen.getByLabelText(/^Role$/i);
    fireEvent.change(roleInput, { target: { value: '   ' } });
    fireEvent.blur(roleInput);
    expect(roleInput).toHaveValue('');

    fireEvent.change(roleInput, { target: { value: 'Custom Preview Role' } });
    fireEvent.blur(roleInput);

    expect(setItemSpy).not.toHaveBeenCalled();
    expect(useCharacterConfigStore.getState().configs).toEqual({});
    setItemSpy.mockRestore();
  });

  it('keeps drawer closed on invalid ?pilot= query and blocks background 1-3 shortcuts while open', () => {
    window.history.replaceState(null, '', '/?pilot=999999999');

    render(
      <CockpitShell enableWorker={false}>
        <OpsDeskView />
      </CockpitShell>
    );

    expect(screen.queryByRole('tab', { name: /^Timers$/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Kestrel Scout' }));
    expect(screen.getByRole('tab', { name: /^Timers$/i })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: '2' });
    expect(window.location.pathname).toBe('/');
  });
});
