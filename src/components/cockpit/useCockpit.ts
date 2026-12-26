import { createContext, use } from 'react';
import type React from 'react';
import type { CharacterConfig, CharacterStatus } from '../../schemas/storage';
import type { TableDensityMode } from '../../store/useSettingsStore';
import type {
  FleetSortKey,
  FleetStatusFilter,
  FleetSummaryTotals,
  NextUpExpiry,
  PilotSummary,
} from '../../utils/fleetSummary';

export interface CockpitContextValue {
  readonly isInsideCockpit: boolean;
  readonly isMockMode: boolean;
  readonly isPreviewMode: boolean;
  readonly characters: Record<string, CharacterStatus>;
  readonly configs: Record<string, CharacterConfig>;
  readonly pilots: readonly PilotSummary[];
  readonly filteredPilots: readonly PilotSummary[];
  readonly totals: FleetSummaryTotals;
  readonly totalSp: number;
  readonly nextUp: NextUpExpiry | null;
  readonly lastPolled: number | null;
  readonly nowMs: number;
  readonly statusFilter: FleetStatusFilter;
  readonly setStatusFilter: (next: FleetStatusFilter) => void;
  readonly sortBy: FleetSortKey;
  readonly setSortBy: (next: FleetSortKey) => void;
  readonly tableDensity: TableDensityMode;
  readonly setTableDensity: (next: TableDensityMode) => void;
  readonly searchQuery: string;
  readonly setSearchQuery: (next: string) => void;
  readonly searchInputRef: React.RefObject<HTMLInputElement | null>;
  readonly selectedPilotId: string | null;
  readonly mobileInspectorOpen: boolean;
  readonly desktopInspectorOpen: boolean;
  readonly setDesktopInspectorOpen: (open: boolean) => void;
  readonly selectPilot: (charId: string, openMobileSheet?: boolean) => void;
  readonly closeMobileInspector: () => void;
  readonly toggleMockMode: () => Promise<void>;
  readonly refreshFleet: () => void;
  readonly addPilot: () => void;
  readonly removePilot: (charId: string) => Promise<void>;
  readonly updatePilotRoleTag: (charId: string, value: string) => void;
  readonly updatePilotNote: (charId: string, value: string) => void;
}

export const CockpitContext = createContext<CockpitContextValue | null>(null);

export function useOptionalCockpit(): CockpitContextValue | null {
  return use(CockpitContext);
}

export function useCockpit(): CockpitContextValue {
  const ctx = use(CockpitContext);
  if (!ctx) {
    throw new Error('useCockpit must be called within CockpitProvider');
  }
  return ctx;
}
