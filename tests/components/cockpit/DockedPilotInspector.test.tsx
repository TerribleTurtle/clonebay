// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CockpitProvider } from '../../../src/components/cockpit/CockpitContext';
import { DockedPilotInspector } from '../../../src/components/cockpit/DockedPilotInspector';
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

  it('edits Role Tag and Note in live mode and persists to useCharacterConfigStore', () => {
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
        <DockedPilotInspector />
      </CockpitProvider>
    );

    // Default sorts red severity first => Beta Pilot
    expect(screen.getAllByText('Beta Pilot').length).toBeGreaterThan(0);

    const roleInput = screen.getAllByLabelText(/^Role$/i)[0]!;
    fireEvent.change(roleInput, { target: { value: 'Cynosural Alt' } });
    fireEvent.blur(roleInput);

    const noteInput = screen.getAllByLabelText(/^Note$/i)[0]!;
    fireEvent.change(noteInput, { target: { value: 'Keep liquid ozone in cargo.' } });
    fireEvent.blur(noteInput);

    expect(useCharacterConfigStore.getState().configs['1002']?.roleTag).toBe('Cynosural Alt');
    expect(useCharacterConfigStore.getState().configs['1002']?.note).toBe(
      'Keep liquid ozone in cargo.'
    );

    // Step to next pilot via Next button
    const nextBtn = screen.getAllByRole('button', { name: /Next pilot/i })[0]!;
    fireEvent.click(nextBtn);
    expect(screen.getAllByText('Alpha Pilot').length).toBeGreaterThan(0);
  });

  it('switches Telemetry/Config/Scopes tabs and confirms pilot removal in live mode', async () => {
    const removeSpy = vi.spyOn(CharacterService, 'removeAndReload').mockResolvedValue();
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

    const configTab = screen.getAllByRole('tab', { name: /^Config$/i })[0]!;
    fireEvent.click(configTab);
    expect(configTab).toHaveAttribute('aria-selected', 'true');

    const removeBtn = screen.getAllByRole('button', { name: /^Remove Pilot$/i })[0]!;
    fireEvent.click(removeBtn);

    const confirmHeading = await screen.findByText(/Remove Removable Pilot/i);
    expect(confirmHeading).toBeInTheDocument();

    const confirmButtons = screen.getAllByRole('button', { name: /^Remove Pilot$/i });
    fireEvent.click(confirmButtons[confirmButtons.length - 1]!);

    await waitFor(() => {
      expect(removeSpy).toHaveBeenCalledWith('2001');
    });

    const scopesTab = screen.getAllByRole('tab', { name: /^Scopes$/i })[0]!;
    fireEvent.click(scopesTab);
    expect(scopesTab).toHaveAttribute('aria-selected', 'true');

    removeSpy.mockRestore();
  });

  it('keeps browser storage untouched when editing preview role tags', () => {
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');

    render(
      <CockpitProvider enableWorker={false}>
        <DockedPilotInspector />
      </CockpitProvider>
    );

    const roleInput = screen.getAllByLabelText(/^Role$/i)[0]!;
    fireEvent.change(roleInput, { target: { value: 'Custom Preview Role' } });
    fireEvent.blur(roleInput);

    expect(setItemSpy).not.toHaveBeenCalled();
    expect(useCharacterConfigStore.getState().configs).toEqual({});
    setItemSpy.mockRestore();
  });
});
