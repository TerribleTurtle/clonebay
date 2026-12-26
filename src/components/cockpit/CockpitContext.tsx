import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from '../../hooks/use-toast';
import { useEsiWorkerManager } from '../../hooks/useEsiWorkerManager';
import { useNowMs } from '../../hooks/useNowMs';
import { useAppRouter, usePathname, useQueryParams } from '../../lib/navigation';
import {
  PILOT_NOTE_MAX_LENGTH,
  ROLE_TAG_MAX_LENGTH,
  type CharacterConfig,
} from '../../schemas/storage';
import { CharacterService } from '../../services/CharacterService';
import { useBoundStore } from '../../store/useBoundStore';
import { useCharacterConfigStore } from '../../store/useCharacterConfigStore';
import { useSettingsStore, type TableDensityMode } from '../../store/useSettingsStore';
import {
  findNextUpExpiry,
  summarizeFleet,
  type FleetSortKey,
  type FleetStatusFilter,
} from '../../utils/fleetSummary';
import { calculateFleetTotalSp } from '../../utils/fleetWorkbench';
import { logger } from '../../utils/logger';
import { consumeAuthFeedback } from '../../utils/PkceStorage';
import { buildPreviewFleetSnapshot } from '../../utils/previewFleet';
import { isWorkbenchRoute, normalizePathname, resolveRouteTitle } from './cockpitConfig';
import { CockpitContext, type CockpitContextValue } from './useCockpit';

const AUTH_WARNING_TOAST_MS = 9000;
const DESKTOP_BREAKPOINT_PX = 1024;
const DEFAULT_DASHBOARD_TITLE = 'Clone Bay | Unofficial Multibox Command Center';

interface CockpitProviderProps {
  children: React.ReactNode;
  enableWorker?: boolean;
}

export const CockpitProvider: React.FC<CockpitProviderProps> = ({
  children,
  enableWorker = true,
}) => {
  const storeCharacters = useBoundStore((state) => state.characters);
  const storeLastPolled = useBoundStore((state) => state.lastPolled);
  const storeConfigs = useCharacterConfigStore((state) => state.configs);
  const setStoreRoleTag = useCharacterConfigStore((state) => state.setRoleTag);
  const setStoreNote = useCharacterConfigStore((state) => state.setNote);
  const isMockMode = useSettingsStore((state) => state.isMockMode);
  const walletRed = useSettingsStore((state) => state.walletRedThreshold);
  const walletYellow = useSettingsStore((state) => state.walletYellowThreshold);
  const storeSortBy = useSettingsStore((state) => state.sortBy);
  const setStoreSortBy = useSettingsStore((state) => state.setSortBy);
  const storeTableDensity = useSettingsStore((state) => state.tableDensity);
  const setStoreTableDensity = useSettingsStore((state) => state.setTableDensity);

  const router = useAppRouter();
  const pathname = usePathname();
  const queryParams = useQueryParams();
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [previewAnchorMs] = useState<number>(() => Date.now());
  const [previewConfigEdits, setPreviewConfigEdits] = useState<Record<string, CharacterConfig>>({});
  const [previewSortBy, setPreviewSortBy] = useState<FleetSortKey>('alerts');
  const [previewDensity, setPreviewDensity] = useState<TableDensityMode>('triage');
  const [statusFilter, setStatusFilter] = useState<FleetStatusFilter>(() => {
    const initial = queryParams.get('filter');
    return initial === 'red' || initial === 'yellow' || initial === 'green' ? initial : 'all';
  });
  const [searchQuery, setSearchQuery] = useState('');
  const [explicitPilotId, setExplicitPilotId] = useState<string | null>(
    () => queryParams.get('pilot')
  );
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
  const [desktopInspectorOpen, setDesktopInspectorOpen] = useState(true);

  useEsiWorkerManager(enableWorker);

  const isPreviewMode = Object.keys(storeCharacters).length === 0 && !isMockMode;
  const sortBy = isPreviewMode ? previewSortBy : storeSortBy;
  const tableDensity = isPreviewMode ? previewDensity : storeTableDensity;

  const setSortBy = useCallback(
    (next: FleetSortKey) => {
      if (isPreviewMode) setPreviewSortBy(next);
      else setStoreSortBy(next);
    },
    [isPreviewMode, setStoreSortBy]
  );

  const setTableDensity = useCallback(
    (next: TableDensityMode) => {
      if (isPreviewMode) setPreviewDensity(next);
      else setStoreTableDensity(next);
    },
    [isPreviewMode, setStoreTableDensity]
  );

  const previewSnapshot = useMemo(
    () => (isPreviewMode ? buildPreviewFleetSnapshot(previewAnchorMs) : null),
    [isPreviewMode, previewAnchorMs]
  );

  const characters = useMemo(
    () => (isPreviewMode && previewSnapshot ? previewSnapshot.characters : storeCharacters),
    [isPreviewMode, previewSnapshot, storeCharacters]
  );
  const configs = useMemo(() => {
    if (!isPreviewMode || !previewSnapshot) return storeConfigs;
    return { ...previewSnapshot.configs, ...previewConfigEdits };
  }, [isPreviewMode, previewSnapshot, previewConfigEdits, storeConfigs]);
  const lastPolled = isPreviewMode && previewSnapshot ? previewSnapshot.lastPolled : storeLastPolled;

  const { pilots, totals } = useMemo(
    () => summarizeFleet(characters, configs, walletRed, walletYellow, sortBy),
    [characters, configs, walletRed, walletYellow, sortBy]
  );

  const filteredPilots = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return pilots.filter((pilot) => {
      if (statusFilter !== 'all' && pilot.severity !== statusFilter) return false;
      if (query.length === 0) return true;
      const loc = (characters[pilot.characterId]?.locationName ?? '').toLowerCase();
      const role = (configs[pilot.characterId]?.roleTag ?? '').toLowerCase();
      return (
        pilot.displayName.toLowerCase().includes(query) ||
        loc.includes(query) ||
        role.includes(query)
      );
    });
  }, [pilots, statusFilter, searchQuery, characters, configs]);

  const nowMs = useNowMs(pilots.length > 0);
  const totalSp = useMemo(() => calculateFleetTotalSp(characters), [characters]);
  const nextUp = useMemo(() => findNextUpExpiry(pilots, nowMs), [pilots, nowMs]);

  const selectedPilotId = useMemo(() => {
    if (explicitPilotId && explicitPilotId in characters) return explicitPilotId;
    return filteredPilots[0]?.characterId ?? pilots[0]?.characterId ?? null;
  }, [explicitPilotId, characters, filteredPilots, pilots]);

  const selectPilot = useCallback((charId: string, revealInspector = false) => {
    setExplicitPilotId(charId);
    if (!revealInspector) return;
    const isDesktop =
      typeof window !== 'undefined' && window.innerWidth >= DESKTOP_BREAKPOINT_PX;
    if (isDesktop) {
      setDesktopInspectorOpen(true);
    } else {
      setMobileInspectorOpen(true);
    }
  }, []);

  const closeMobileInspector = useCallback(() => setMobileInspectorOpen(false), []);

  const toggleMockMode = useCallback(async () => {
    try {
      setExplicitPilotId(null);
      setMobileInspectorOpen(false);
      setStatusFilter('all');
      setSearchQuery('');
      await CharacterService.toggleMockMode(isMockMode);
    } catch (error) {
      logger.error('[Cockpit] Failed to toggle mock mode:', error);
    }
  }, [isMockMode]);

  const refreshFleet = useCallback(() => {
    CharacterService.refreshFleet();
  }, []);

  const addPilot = useCallback(() => {
    router.push('/auth/login');
  }, [router]);

  const removePilot = useCallback(async (charId: string) => {
    await CharacterService.removeAndReload(charId);
  }, []);

  const updatePilotRoleTag = useCallback(
    (charId: string, value: string) => {
      if (!isPreviewMode) {
        setStoreRoleTag(charId, value);
        return;
      }
      const normalized = value.trim().slice(0, ROLE_TAG_MAX_LENGTH);
      setPreviewConfigEdits((prev) => {
        const base = prev[charId] ?? previewSnapshot?.configs[charId];
        if (!base) return prev;
        const next: CharacterConfig = { ...base };
        if (normalized.length > 0) next.roleTag = normalized;
        else delete next.roleTag;
        return { ...prev, [charId]: next };
      });
    },
    [isPreviewMode, previewSnapshot, setStoreRoleTag]
  );

  const updatePilotNote = useCallback(
    (charId: string, value: string) => {
      if (!isPreviewMode) {
        setStoreNote(charId, value);
        return;
      }
      const normalized = value.trim().slice(0, PILOT_NOTE_MAX_LENGTH);
      setPreviewConfigEdits((prev) => {
        const base = prev[charId] ?? previewSnapshot?.configs[charId];
        if (!base) return prev;
        const next: CharacterConfig = { ...base };
        if (normalized.length > 0) next.note = normalized;
        else delete next.note;
        return { ...prev, [charId]: next };
      });
    },
    [isPreviewMode, previewSnapshot, setStoreNote]
  );

  useEffect(() => {
    const feedback = consumeAuthFeedback();
    if (feedback) {
      toast({
        type: feedback.type,
        title: feedback.title,
        ...(feedback.description ? { description: feedback.description } : {}),
        ...(feedback.type === 'warning' ? { duration: AUTH_WARNING_TOAST_MS } : {}),
      });
    }
  }, []);

  useEffect(() => {
    if (!isWorkbenchRoute(pathname) || (isMockMode && pilots.length === 0)) return;
    const nextParams = new URLSearchParams();
    if (statusFilter !== 'all') nextParams.set('filter', statusFilter);
    if (explicitPilotId && explicitPilotId in characters) {
      nextParams.set('pilot', explicitPilotId);
    }
    const nextSearch = nextParams.toString();
    const currentSearch = queryParams.toString();
    if (nextSearch !== currentSearch) {
      router.replace(nextSearch ? `${pathname}?${nextSearch}` : pathname);
    }
  }, [pathname, isMockMode, pilots.length, statusFilter, explicitPilotId, characters, queryParams, router]);

  useEffect(() => {
    if (!isWorkbenchRoute(pathname) || isPreviewMode) return;
    const normalized = normalizePathname(pathname);
    const baseTitle =
      normalized === '/'
        ? DEFAULT_DASHBOARD_TITLE
        : `${resolveRouteTitle(pathname)} | Clone Bay (Unofficial)`;
    document.title = totals.urgentCount > 0 ? `(${totals.urgentCount}!) ${baseTitle}` : baseTitle;
    return () => {
      document.title = baseTitle;
    };
  }, [pathname, isPreviewMode, totals.urgentCount]);

  const value = useMemo<CockpitContextValue>(
    () => ({
      isInsideCockpit: true,
      isMockMode,
      isPreviewMode,
      characters,
      configs,
      pilots,
      filteredPilots,
      totals,
      totalSp,
      nextUp,
      lastPolled,
      nowMs,
      statusFilter,
      setStatusFilter,
      sortBy,
      setSortBy,
      tableDensity,
      setTableDensity,
      searchQuery,
      setSearchQuery,
      searchInputRef,
      selectedPilotId,
      mobileInspectorOpen,
      desktopInspectorOpen,
      setDesktopInspectorOpen,
      selectPilot,
      closeMobileInspector,
      toggleMockMode,
      refreshFleet,
      addPilot,
      removePilot,
      updatePilotRoleTag,
      updatePilotNote,
    }),
    [
      isMockMode,
      isPreviewMode,
      characters,
      configs,
      pilots,
      filteredPilots,
      totals,
      totalSp,
      nextUp,
      lastPolled,
      nowMs,
      statusFilter,
      sortBy,
      setSortBy,
      tableDensity,
      setTableDensity,
      searchQuery,
      selectedPilotId,
      mobileInspectorOpen,
      desktopInspectorOpen,
      selectPilot,
      closeMobileInspector,
      toggleMockMode,
      refreshFleet,
      addPilot,
      removePilot,
      updatePilotRoleTag,
      updatePilotNote,
    ]
  );

  return <CockpitContext value={value}>{children}</CockpitContext>;
};
