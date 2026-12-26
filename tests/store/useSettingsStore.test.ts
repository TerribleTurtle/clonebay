import { describe, it, expect, beforeEach } from 'vitest';
import { useSettingsStore } from '../../src/store/useSettingsStore';

describe('useSettingsStore', () => {
  beforeEach(() => {
    useSettingsStore.getState().resetToDefaults();
  });

  it('initializes with defaults including dashboard view, sort, and density preferences', () => {
    const state = useSettingsStore.getState();
    expect(state.walletYellowThreshold).toBe(500000000);
    expect(state.walletRedThreshold).toBe(100000000);
    expect(state.viewMode).toBe('cards');
    expect(state.sortBy).toBe('alerts');
    expect(state.tableDensity).toBe('triage');
  });

  it('updates thresholds and dashboard preferences and resets cleanly', () => {
    useSettingsStore.getState().setWalletYellowThreshold(200);
    useSettingsStore.getState().setWalletRedThreshold(100);
    useSettingsStore.getState().setViewMode('table');
    useSettingsStore.getState().setSortBy('timer');
    useSettingsStore.getState().setTableDensity('expanded');

    let state = useSettingsStore.getState();
    expect(state.walletYellowThreshold).toBe(200);
    expect(state.walletRedThreshold).toBe(100);
    expect(state.viewMode).toBe('table');
    expect(state.sortBy).toBe('timer');
    expect(state.tableDensity).toBe('expanded');

    useSettingsStore.getState().resetToDefaults();
    state = useSettingsStore.getState();
    expect(state.viewMode).toBe('cards');
    expect(state.sortBy).toBe('alerts');
    expect(state.tableDensity).toBe('triage');
  });
});
