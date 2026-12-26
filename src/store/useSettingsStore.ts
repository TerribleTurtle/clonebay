import { create } from 'zustand';

export type DashboardViewMode = 'cards' | 'table';
export type FleetSortPreference = 'alerts' | 'name' | 'isk' | 'timer';
export type TableDensityMode = 'triage' | 'expanded';

export interface SettingsState {
  walletYellowThreshold: number;
  walletRedThreshold: number;
  isMockMode: boolean;
  viewMode: DashboardViewMode;
  sortBy: FleetSortPreference;
  tableDensity: TableDensityMode;
  setWalletYellowThreshold: (val: number) => void;
  setWalletRedThreshold: (val: number) => void;
  setMockMode: (val: boolean) => void;
  setViewMode: (mode: DashboardViewMode) => void;
  setSortBy: (sort: FleetSortPreference) => void;
  setTableDensity: (density: TableDensityMode) => void;
  resetWalletThresholds: () => void;
  resetToDefaults: () => void;
}

const DEFAULT_SETTINGS = {
  walletYellowThreshold: 500000000, // 500m
  walletRedThreshold: 100000000, // 100m
  isMockMode: false,
  viewMode: 'cards' as const,
  sortBy: 'alerts' as const,
  tableDensity: 'triage' as const,
};

export const useSettingsStore = create<SettingsState>()((set) => ({
  ...DEFAULT_SETTINGS,
  setWalletYellowThreshold: (val) => set({ walletYellowThreshold: val }),
  setWalletRedThreshold: (val) => set({ walletRedThreshold: val }),
  setMockMode: (val) => set({ isMockMode: val }),
  setViewMode: (viewMode) => set({ viewMode }),
  setSortBy: (sortBy) => set({ sortBy }),
  setTableDensity: (tableDensity) => set({ tableDensity }),
  resetWalletThresholds: () =>
    set({
      walletYellowThreshold: DEFAULT_SETTINGS.walletYellowThreshold,
      walletRedThreshold: DEFAULT_SETTINGS.walletRedThreshold,
    }),
  resetToDefaults: () => set(DEFAULT_SETTINGS),
}));
