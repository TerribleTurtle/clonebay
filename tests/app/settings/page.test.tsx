import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import SettingsPage, { metadata as settingsMetadata } from '../../../src/routes/SettingsPage';
import { useDataWipe } from '../../../src/hooks/useDataWipe';
import { useSettingsStore } from '../../../src/store/useSettingsStore';

vi.mock('../../../src/hooks/useDataWipe', () => ({
  useDataWipe: vi.fn(),
}));

describe('SettingsPage', () => {
  beforeEach(() => {
    useSettingsStore.getState().resetToDefaults();
    (useDataWipe as ReturnType<typeof vi.fn>).mockReturnValue({ handleWipeData: vi.fn() });
  });

  afterEach(() => {
    useSettingsStore.getState().resetToDefaults();
  });

  it('calls handleWipeData on Wipe All Local Browser Data and links to Diagnostic Logs', () => {
    const mockHandleWipeData = vi.fn();
    (useDataWipe as ReturnType<typeof vi.fn>).mockReturnValue({ handleWipeData: mockHandleWipeData });

    render(<SettingsPage />);
    expect(screen.getByRole('link', { name: /Diagnostic Logs/i })).toHaveAttribute('href', '/debug');
    expect(screen.getByText('= 500.0M ISK')).toBeInTheDocument();
    expect(screen.getByText('= 100.0M ISK')).toBeInTheDocument();
    expect(screen.getByText(/How alert colors work/i)).toBeInTheDocument();

    const wipeBtn = screen.getByRole('button', { name: /Wipe All Local Browser Data/i });
    fireEvent.click(wipeBtn);

    expect(mockHandleWipeData).toHaveBeenCalledWith(
      expect.stringContaining('WARNING: This will wipe all SSO tokens and ESI cache.')
    );
  });

  it('exports route title and noindex metadata', () => {
    expect(settingsMetadata.title).toBe('Settings | Clone Bay (Unofficial)');
    expect(settingsMetadata.robots).toEqual({ index: false, follow: false });
  });

  it('re-syncs draft inputs and clears validation errors when useSettingsStore updates externally', () => {
    render(<SettingsPage />);

    const yellowInput = screen.getByLabelText(/Wallet ISK Warning \(Yellow\)/i);
    const redInput = screen.getByLabelText(/Wallet ISK Critical \(Red\)/i);

    expect(yellowInput).toHaveValue(500000000);
    expect(redInput).toHaveValue(100000000);

    fireEvent.change(yellowInput, { target: { value: '50000000' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Settings/i }));
    expect(screen.getAllByRole('alert').length).toBeGreaterThan(0);
    expect(yellowInput).toHaveFocus();

    act(() => {
      useSettingsStore.getState().setWalletYellowThreshold(750000000);
      useSettingsStore.getState().setWalletRedThreshold(250000000);
    });

    expect(yellowInput).toHaveValue(750000000);
    expect(redInput).toHaveValue(250000000);
    expect(screen.queryAllByRole('alert')).toHaveLength(0);

    act(() => {
      useSettingsStore.getState().resetToDefaults();
    });

    expect(yellowInput).toHaveValue(500000000);
    expect(redInput).toHaveValue(100000000);
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
  });

  it('saves valid edits and clears dirty draft on Reset to Defaults even when store is already at defaults', () => {
    render(<SettingsPage />);

    const yellowInput = screen.getByLabelText(/Wallet ISK Warning \(Yellow\)/i);
    const redInput = screen.getByLabelText(/Wallet ISK Critical \(Red\)/i);

    fireEvent.change(yellowInput, { target: { value: '123456' } });
    expect(yellowInput).toHaveValue(123456);
    expect(screen.getByText(/Unsaved changes/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Reset to Defaults/i }));
    expect(yellowInput).toHaveValue(500000000);

    fireEvent.change(yellowInput, { target: { value: '800000000' } });
    fireEvent.change(redInput, { target: { value: '200000000' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Settings/i }));

    expect(useSettingsStore.getState().walletYellowThreshold).toBe(800000000);
    expect(useSettingsStore.getState().walletRedThreshold).toBe(200000000);
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
  });

  it('preserves isMockMode and fleet sort/density preferences on Reset to Defaults', () => {
    useSettingsStore.getState().setMockMode(true);
    useSettingsStore.getState().setSortBy('timer');
    useSettingsStore.getState().setTableDensity('expanded');
    useSettingsStore.getState().setWalletYellowThreshold(900_000_000);
    useSettingsStore.getState().setWalletRedThreshold(250_000_000);

    render(<SettingsPage />);
    fireEvent.click(screen.getByRole('button', { name: /Reset to Defaults/i }));

    const state = useSettingsStore.getState();
    expect(state.walletYellowThreshold).toBe(500_000_000);
    expect(state.walletRedThreshold).toBe(100_000_000);
    expect(state.isMockMode).toBe(true);
    expect(state.sortBy).toBe('timer');
    expect(state.tableDensity).toBe('expanded');
  });

  it('supports default sort selection, quick ISK preset chips, and audio alert toggle', () => {
    render(<SettingsPage />);

    fireEvent.click(screen.getByRole('button', { name: /^Soonest timer$/i }));
    expect(useSettingsStore.getState().sortBy).toBe('timer');

    const yellowPresets = screen.getByRole('group', { name: /Yellow threshold presets/i });
    const oneBillionBtn = Array.from(yellowPresets.querySelectorAll('button')).find(
      (btn) => btn.textContent === '1B'
    )!;
    fireEvent.click(oneBillionBtn);
    expect(screen.getByLabelText(/Wallet ISK Warning \(Yellow\)/i)).toHaveValue(1_000_000_000);

    fireEvent.click(screen.getByRole('button', { name: /Save Settings/i }));
    expect(useSettingsStore.getState().walletYellowThreshold).toBe(1_000_000_000);

    const audioCheckbox = screen.getByLabelText(/Audio chime on Red alert/i);
    fireEvent.click(audioCheckbox);
    expect(useSettingsStore.getState().audioAlertsEnabled).toBe(true);

    expect(screen.getByRole('button', { name: /^Test sound$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Test notification$/i })).toBeInTheDocument();
  });
});
