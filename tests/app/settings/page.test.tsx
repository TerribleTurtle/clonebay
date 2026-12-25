import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import SettingsPage from '../../../src/app/settings/page';
import { metadata as settingsMetadata } from '../../../src/app/settings/layout';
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

  it('calls handleWipeData on Initiate Total Local Data Wipe', () => {
    const mockHandleWipeData = vi.fn();
    (useDataWipe as ReturnType<typeof vi.fn>).mockReturnValue({ handleWipeData: mockHandleWipeData });

    render(<SettingsPage />);
    const wipeBtn = screen.getByRole('button', { name: /Initiate Total Local Data Wipe/i });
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

    // Enter invalid draft (yellow <= red) and trigger validation error
    fireEvent.change(yellowInput, { target: { value: '50000000' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Settings/i }));
    expect(screen.getAllByRole('alert').length).toBeGreaterThan(0);

    // External store update (e.g. cross-tab storage reconciliation) must override stale draft and clear errors
    act(() => {
      useSettingsStore.getState().setWalletYellowThreshold(750000000);
      useSettingsStore.getState().setWalletRedThreshold(250000000);
    });

    expect(yellowInput).toHaveValue(750000000);
    expect(redInput).toHaveValue(250000000);
    expect(screen.queryAllByRole('alert')).toHaveLength(0);

    // Returning store to original values (A -> B -> A) must NOT resurrect discarded invalid draft or errors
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

    // Dirty edit while store is still at defaults -> Reset to Defaults restores defaults
    fireEvent.change(yellowInput, { target: { value: '123456' } });
    expect(yellowInput).toHaveValue(123456);
    fireEvent.click(screen.getByRole('button', { name: /Reset to Defaults/i }));
    expect(yellowInput).toHaveValue(500000000);

    // Valid edit + Save persists to useSettingsStore
    fireEvent.change(yellowInput, { target: { value: '800000000' } });
    fireEvent.change(redInput, { target: { value: '200000000' } });
    fireEvent.click(screen.getByRole('button', { name: /Save Settings/i }));

    expect(useSettingsStore.getState().walletYellowThreshold).toBe(800000000);
    expect(useSettingsStore.getState().walletRedThreshold).toBe(200000000);
    expect(screen.queryAllByRole('alert')).toHaveLength(0);
  });
});
