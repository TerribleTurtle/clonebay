import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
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
import { StatePersistenceService } from '../../services/StatePersistenceService';
import { useBoundStore } from '../../store/useBoundStore';
import { useCharacterConfigStore } from '../../store/useCharacterConfigStore';
import { useSettingsStore, type TableDensityMode } from '../../store/useSettingsStore';
import {
  summarizeFleet,
  type FleetSortKey,
  type FleetStatusFilter,
  type PilotSeverity,
} from '../../utils/fleetSummary';
import {
  detectNewlyRedPilots,
  playAlertChime,
  sendDesktopRedAlert,
} from '../../utils/alertNotifier';
import { calculateFleetTotalSp } from '../../utils/fleetWorkbench';
import { logger } from '../../utils/logger';
import { consumeAuthFeedback } from '../../utils/PkceStorage';
import { buildPreviewFleetSnapshot } from '../../utils/previewFleet';
import { isWorkbenchRoute, normalizePathname, resolveRouteTitle } from './cockpitConfig';
import { CockpitContext, type CockpitContextValue } from './useCockpit';

const AUTH_WARNING_TOAST_MS = 9000;
const DEFAULT_DASHBOARD_TITLE = 'Clone Bay | Unofficial Multibox Command Center';

const subscribeWipeState = (listener: () => void) =>
  StatePersistenceService.subscribeWipeState(listener);
const getIsWipingSnapshot = () => StatePersistenceService.isWipeInProgress();
const getIsWipedIdleSnapshot = () => StatePersistenceService.isWipedIdleState();
const getFalseServerSnapshot = () => false;

function isAuthRoute(pathname: string): boolean {
  const normalized = normalizePathname(pathname);
  return normalized === '/auth' || normalized.startsWith('/auth/');
}

interface CockpitProviderProps {
  children: React.ReactNode;
  enableWorker?: boolean;
}

export const CockpitProvider: React.FC<CockpitProviderProps> = ({
  children,
  enableWorker = true,
}) => {
  const storeCharacters = useBoundStore((state) => state.characters);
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
  const audioAlertsEnabled = useSettingsStore((state) => state.audioAlertsEnabled);
  const desktopAlertsEnabled = useSettingsStore((state) => state.desktopAlertsEnabled);

  const router = useAppRouter();
  const pathname = usePathname();
  const queryParams = useQueryParams();
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const prevSeverityMapRef = useRef<Map<string, PilotSeverity>>(new Map());
  const prevMockModeRef = useRef<boolean>(isMockMode);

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
  const [inspectorRequested, setInspectorRequested] = useState<boolean>(
    () => Boolean(queryParams.get('pilot'))
  );
  const [prevUrlPilot, setPrevUrlPilot] = useState<string | null>(() => queryParams.get('pilot'));
  const urlPilot = queryParams.get('pilot');
  if (urlPilot !== prevUrlPilot) {
    setPrevUrlPilot(urlPilot);
    if (urlPilot) {
      setExplicitPilotId(urlPilot);
      setInspectorRequested(true);
    } else {
      setInspectorRequested(false);
    }
  }

  const isWiping = useSyncExternalStore(
    subscribeWipeState,
    getIsWipingSnapshot,
    getFalseServerSnapshot
  );
  const isWipedIdle = useSyncExternalStore(
    subscribeWipeState,
    getIsWipedIdleSnapshot,
    getFalseServerSnapshot
  );
  const hasStoreCharacters = Object.keys(storeCharacters).length > 0;
  const workerBlockedByWipe = isWiping || (isWipedIdle && !isMockMode && !hasStoreCharacters);

  useEsiWorkerManager(enableWorker && !isAuthRoute(pathname) && !workerBlockedByWipe);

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

  const hasValidExplicitPilot = Boolean(explicitPilotId && explicitPilotId in characters);
  const inspectorOpen = inspectorRequested && hasValidExplicitPilot;

  const selectedPilotId = useMemo(() => {
    if (hasValidExplicitPilot) return explicitPilotId;
    return filteredPilots[0]?.characterId ?? pilots[0]?.characterId ?? null;
  }, [hasValidExplicitPilot, explicitPilotId, filteredPilots, pilots]);

  const selectPilot = useCallback((charId: string, openDrawer = false) => {
    setExplicitPilotId(charId);
    if (openDrawer) {
      setInspectorRequested(true);
    }
  }, []);

  const closeInspector = useCallback(() => {
    setInspectorRequested(false);
  }, []);

  const toggleMockMode = useCallback(async () => {
    try {
      setExplicitPilotId(null);
      setInspectorRequested(false);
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
    if (isPreviewMode) {
      prevSeverityMapRef.current = new Map();
      prevMockModeRef.current = isMockMode;
      return;
    }
    if (prevMockModeRef.current !== isMockMode) {
      prevMockModeRef.current = isMockMode;
      prevSeverityMapRef.current = new Map(pilots.map((p) => [p.characterId, p.severity]));
      return;
    }
    const newlyRed = detectNewlyRedPilots(prevSeverityMapRef.current, pilots);
    prevSeverityMapRef.current = new Map(pilots.map((p) => [p.characterId, p.severity]));
    if (newlyRed.length === 0) return;
    if (audioAlertsEnabled) playAlertChime();
    if (desktopAlertsEnabled) sendDesktopRedAlert(newlyRed);
  }, [isPreviewMode, isMockMode, pilots, audioAlertsEnabled, desktopAlertsEnabled]);

  useEffect(() => {
    if (!isWorkbenchRoute(pathname)) return;
    const feedback = consumeAuthFeedback();
    if (feedback) {
      toast({
        type: feedback.type,
        title: feedback.title,
        ...(feedback.description ? { description: feedback.description } : {}),
        ...(feedback.type === 'warning' ? { duration: AUTH_WARNING_TOAST_MS } : {}),
      });
    }
  }, [pathname]);

  useEffect(() => {
    if (!isWorkbenchRoute(pathname) || (isMockMode && pilots.length === 0)) return;
    const nextParams = new URLSearchParams();
    if (statusFilter !== 'all') nextParams.set('filter', statusFilter);
    if (inspectorOpen && explicitPilotId && explicitPilotId in characters) {
      nextParams.set('pilot', explicitPilotId);
    }
    const nextSearch = nextParams.toString();
    const currentSearch = queryParams.toString();
    if (nextSearch !== currentSearch) {
      router.replace(nextSearch ? `${pathname}?${nextSearch}` : pathname);
    }
  }, [pathname, isMockMode, pilots.length, statusFilter, inspectorOpen, explicitPilotId, characters, queryParams, router]);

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
      inspectorOpen,
      selectPilot,
      closeInspector,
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
      nowMs,
      statusFilter,
      sortBy,
      setSortBy,
      tableDensity,
      setTableDensity,
      searchQuery,
      selectedPilotId,
      inspectorOpen,
      selectPilot,
      closeInspector,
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
