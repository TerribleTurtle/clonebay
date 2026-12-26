import { create } from 'zustand';

export type FleetSortPreference = 'alerts' | 'name' | 'isk' | 'timer';
export type TableDensityMode = 'triage' | 'expanded';

export interface SettingsState {
  walletYellowThreshold: number;
  walletRedThreshold: number;
  isMockMode: boolean;
  sortBy: FleetSortPreference;
  tableDensity: TableDensityMode;
  audioAlertsEnabled: boolean;
  desktopAlertsEnabled: boolean;
  setWalletYellowThreshold: (val: number) => void;
  setWalletRedThreshold: (val: number) => void;
  setMockMode: (val: boolean) => void;
  setSortBy: (sort: FleetSortPreference) => void;
  setTableDensity: (density: TableDensityMode) => void;
  setAudioAlertsEnabled: (enabled: boolean) => void;
  setDesktopAlertsEnabled: (enabled: boolean) => void;
  resetWalletThresholds: () => void;
  resetToDefaults: () => void;
}

const DEFAULT_SETTINGS = {
  walletYellowThreshold: 500000000, // 500m
  walletRedThreshold: 100000000, // 100m
  isMockMode: false,
  sortBy: 'alerts' as const,
  tableDensity: 'triage' as const,
  audioAlertsEnabled: false,
  desktopAlertsEnabled: false,
};

export const useSettingsStore = create<SettingsState>()((set) => ({
  ...DEFAULT_SETTINGS,
  setWalletYellowThreshold: (val) => set({ walletYellowThreshold: val }),
  setWalletRedThreshold: (val) => set({ walletRedThreshold: val }),
  setMockMode: (val) => set({ isMockMode: val }),
  setSortBy: (sortBy) => set({ sortBy }),
  setTableDensity: (tableDensity) => set({ tableDensity }),
  setAudioAlertsEnabled: (audioAlertsEnabled) => set({ audioAlertsEnabled }),
  setDesktopAlertsEnabled: (desktopAlertsEnabled) => set({ desktopAlertsEnabled }),
  resetWalletThresholds: () =>
    set({
      walletYellowThreshold: DEFAULT_SETTINGS.walletYellowThreshold,
      walletRedThreshold: DEFAULT_SETTINGS.walletRedThreshold,
    }),
  resetToDefaults: () => set(DEFAULT_SETTINGS),
}));
