// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CockpitProvider } from '../../../src/components/cockpit/CockpitContext';
import { DockedPilotInspector } from '../../../src/components/cockpit/DockedPilotInspector';
import { TelemetryStrip } from '../../../src/components/cockpit/TelemetryStrip';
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

  it('reveals click-to-edit Role Tag and Note in live mode and persists to useCharacterConfigStore', () => {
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

    expect(screen.getAllByText('Beta Pilot').length).toBeGreaterThan(0);

    // Progressive disclosure: Role/Note inputs are hidden until Edit is clicked
    expect(screen.queryByLabelText(/^Role$/i)).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Edit role & note/i }));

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

    fireEvent.click(screen.getByRole('button', { name: /^Done$/i }));
    expect(screen.queryByLabelText(/^Role$/i)).not.toBeInTheDocument();
    expect(screen.getByText('Cynosural Alt')).toBeInTheDocument();

    const nextBtn = screen.getByRole('button', { name: /Next pilot/i });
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

    // Desktop inspector stays mounted instead of collapsing on removal
    expect(screen.getByRole('complementary', { name: /Pilot Inspector/i })).toBeInTheDocument();

    removeSpy.mockRestore();
  });

  it('trims whitespace-only role/note drafts and toggles desktop inspector Hide/Re-open', () => {
    render(
      <CockpitProvider enableWorker={false}>
        <TelemetryStrip />
        <DockedPilotInspector />
      </CockpitProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Edit role & note/i }));
    const roleInput = screen.getByLabelText(/^Role$/i);
    fireEvent.change(roleInput, { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: /^Done$/i }));
    expect(screen.getByText('No role tag')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Hide pilot inspector/i }));
    expect(screen.queryByRole('complementary', { name: /Pilot Inspector/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Inspector$/i }));
    expect(screen.getByRole('complementary', { name: /Pilot Inspector/i })).toBeInTheDocument();
  });

  it('keeps browser storage untouched when editing preview role tags', () => {
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem');

    render(
      <CockpitProvider enableWorker={false}>
        <DockedPilotInspector />
      </CockpitProvider>
    );

    fireEvent.click(screen.getByRole('button', { name: /Edit role & note/i }));
    const roleInput = screen.getByLabelText(/^Role$/i);
    fireEvent.change(roleInput, { target: { value: 'Custom Preview Role' } });
    fireEvent.blur(roleInput);

    expect(setItemSpy).not.toHaveBeenCalled();
    expect(useCharacterConfigStore.getState().configs).toEqual({});
    setItemSpy.mockRestore();
  });
});
