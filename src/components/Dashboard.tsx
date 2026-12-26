import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { toast } from '../hooks/use-toast';
import { useEsiWorkerManager } from '../hooks/useEsiWorkerManager';
import { useNowMs } from '../hooks/useNowMs';
import { Link, useAppRouter, useQueryParams } from '../lib/navigation';
import { CharacterService } from '../services/CharacterService';
import { useBoundStore } from '../store/useBoundStore';
import { useCharacterConfigStore } from '../store/useCharacterConfigStore';
import { useSettingsStore } from '../store/useSettingsStore';
import {
  findNextUpExpiry,
  summarizeFleet,
  type FleetStatusFilter,
} from '../utils/fleetSummary';
import { logger } from '../utils/logger';
import { consumeAuthFeedback } from '../utils/PkceStorage';
import { CharacterCard } from './CharacterCard';
import { CommandBar } from './CommandBar';
import { OnboardingHero } from './OnboardingHero';
import { PilotDetailDrawer } from './PilotDetailDrawer';
import { PilotTable } from './PilotTable';
import { useOptionalCockpit } from './cockpit/useCockpit';
import { Button } from './ui/Button';

const DEFAULT_DASHBOARD_TITLE = 'Clone Bay | Unofficial Multibox Command Center';
const AUTH_WARNING_TOAST_MS = 9000;

const subscribeNoop = () => () => {};
const getClientMountedSnapshot = () => true;
const getServerMountedSnapshot = () => false;

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

export const Dashboard: React.FC = () => {
  const characters = useBoundStore((state) => state.characters);
  const lastPolled = useBoundStore((state) => state.lastPolled);
  const configs = useCharacterConfigStore((state) => state.configs);
  const isMockMode = useSettingsStore((state) => state.isMockMode);
  const walletRedThreshold = useSettingsStore((state) => state.walletRedThreshold);
  const walletYellowThreshold = useSettingsStore((state) => state.walletYellowThreshold);
  const viewMode = useSettingsStore((state) => state.viewMode);
  const sortBy = useSettingsStore((state) => state.sortBy);
  const tableDensity = useSettingsStore((state) => state.tableDensity);
  const setViewMode = useSettingsStore((state) => state.setViewMode);
  const setSortBy = useSettingsStore((state) => state.setSortBy);
  const setTableDensity = useSettingsStore((state) => state.setTableDensity);

  const mounted = useSyncExternalStore(
    subscribeNoop,
    getClientMountedSnapshot,
    getServerMountedSnapshot
  );
  const router = useAppRouter();
  const queryParams = useQueryParams();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const initialFilter = queryParams.get('filter');
  const [statusFilter, setStatusFilter] = useState<FleetStatusFilter>(
    initialFilter === 'red' || initialFilter === 'yellow' || initialFilter === 'green'
      ? initialFilter
      : 'all'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCharacterId, setSelectedCharacterId] = useState<string | null>(
    () => queryParams.get('pilot')
  );

  const cockpit = useOptionalCockpit();
  useEsiWorkerManager(!cockpit?.isInsideCockpit);

  // Apply one-time URL overrides for view/sort on mount
  const initializedFromUrlRef = useRef(false);
  useEffect(() => {
    if (initializedFromUrlRef.current) return;
    initializedFromUrlRef.current = true;
    const urlView = queryParams.get('view');
    if (urlView === 'cards' || urlView === 'table') {
      setViewMode(urlView);
    }
    const urlSort = queryParams.get('sort');
    if (urlSort === 'alerts' || urlSort === 'name' || urlSort === 'isk' || urlSort === 'timer') {
      setSortBy(urlSort);
    }
  }, [queryParams, setSortBy, setViewMode]);

  const { pilots, totals } = useMemo(
    () =>
      summarizeFleet(characters, configs, walletRedThreshold, walletYellowThreshold, sortBy),
    [characters, configs, walletRedThreshold, walletYellowThreshold, sortBy]
  );

  const filteredPilots = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return pilots.filter((pilot) => {
      if (statusFilter !== 'all' && pilot.severity !== statusFilter) return false;
      if (query.length === 0) return true;
      const loc = (characters[pilot.characterId]?.locationName ?? '').toLowerCase();
      return pilot.displayName.toLowerCase().includes(query) || loc.includes(query);
    });
  }, [pilots, statusFilter, searchQuery, characters]);

  const nowMs = useNowMs(pilots.length > 0);
  const nextUp = useMemo(() => findNextUpExpiry(pilots, nowMs), [pilots, nowMs]);

  const expiredPilots = useMemo(
    () => (isMockMode ? [] : pilots.filter((pilot) => characters[pilot.characterId]?.authExpired)),
    [isMockMode, pilots, characters]
  );
  const activeDrawerId =
    selectedCharacterId && selectedCharacterId in characters ? selectedCharacterId : null;

  // Sync view/sort/filter/pilot to URL query string
  useEffect(() => {
    if (pilots.length === 0) return;
    const nextParams = new URLSearchParams();
    if (viewMode !== 'cards') nextParams.set('view', viewMode);
    if (sortBy !== 'alerts') nextParams.set('sort', sortBy);
    if (statusFilter !== 'all') nextParams.set('filter', statusFilter);
    if (activeDrawerId) nextParams.set('pilot', activeDrawerId);
    const nextSearch = nextParams.toString();
    const currentSearch = queryParams.toString();
    if (nextSearch !== currentSearch) {
      router.replace(nextSearch ? `/?${nextSearch}` : '/');
    }
  }, [viewMode, sortBy, statusFilter, activeDrawerId, pilots.length, queryParams, router]);

  useEffect(() => {
    const handleSlashShortcut = (event: KeyboardEvent) => {
      if (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey) {
        if (isTypingTarget(event.target)) return;
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleSlashShortcut);
    return () => window.removeEventListener('keydown', handleSlashShortcut);
  }, []);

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
    document.title =
      totals.urgentCount > 0 ? `(${totals.urgentCount}!) Clone Bay` : DEFAULT_DASHBOARD_TITLE;
    return () => {
      document.title = DEFAULT_DASHBOARD_TITLE;
    };
  }, [totals.urgentCount]);

  const toggleMockMode = async () => {
    try {
      setSelectedCharacterId(null);
      setStatusFilter('all');
      setSearchQuery('');
      await CharacterService.toggleMockMode(isMockMode);
    } catch (error) {
      logger.error('[Dashboard] Failed to toggle mock mode:', error);
    }
  };

  if (!mounted) {
    return (
      <div
        className="flex-1 flex items-center justify-center font-mono text-xs text-ink-secondary tabular-nums"
        aria-live="polite"
        role="status"
      >
        Loading telemetry...
      </div>
    );
  }

  if (pilots.length === 0 && !isMockMode) {
    return (
      <div className="flex-1 flex flex-col">
        <OnboardingHero
          onConnect={() => router.push('/auth/login')}
          onTryDemo={toggleMockMode}
        />
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col font-mono text-ink-primary tabular-nums">
      <CommandBar
        totals={totals}
        isMockMode={isMockMode}
        lastPolled={lastPolled}
        nowMs={nowMs}
        sortBy={sortBy}
        viewMode={viewMode}
        tableDensity={tableDensity}
        statusFilter={statusFilter}
        searchQuery={searchQuery}
        nextUp={nextUp}
        searchInputRef={searchInputRef}
        onSortChange={setSortBy}
        onViewModeChange={setViewMode}
        onTableDensityChange={setTableDensity}
        onStatusFilterChange={setStatusFilter}
        onSearchChange={setSearchQuery}
        onRefresh={() => CharacterService.refreshFleet()}
        onAddPilot={() => router.push('/auth/login')}
        onToggleDemo={toggleMockMode}
        onInspectPilot={setSelectedCharacterId}
      />

      {expiredPilots.length > 0 && (
        <section
          role="region"
          aria-label="Pilots requiring re-authentication"
          className="border border-status-yellow/60 bg-status-yellow/10 p-3 sm:p-4 mb-4 rounded-none"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono text-xs font-semibold uppercase tracking-wider text-status-yellow">
                {expiredPilots.length}{' '}
                {expiredPilots.length === 1 ? 'pilot needs' : 'pilots need'} EVE SSO Re-Auth
              </p>
              <p className="font-sans text-xs text-ink-secondary mt-0.5">
                CCP keeps your last EVE account signed in. Use Switch Account on CCP&apos;s screen
                if a pilot is on a different account.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {expiredPilots.map((pilot) => (
                <Link
                  key={pilot.characterId}
                  href={`/auth/login?characterId=${encodeURIComponent(pilot.characterId)}`}
                  className="border border-status-yellow bg-canvas px-3 py-1.5 rounded-sm font-mono text-xs font-semibold text-status-yellow hover:bg-status-yellow/15 transition-colors duration-150 min-h-[36px] inline-flex items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  Re-Auth {pilot.displayName}
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {pilots.length === 0 ? (
        <div
          className="border border-line bg-panel p-6 text-center text-xs text-ink-secondary"
          role="status"
          aria-live="polite"
        >
          Loading Demo Fleet...
        </div>
      ) : filteredPilots.length === 0 ? (
        <div className="border border-line bg-panel p-8 text-center space-y-3">
          <p className="font-sans text-sm text-ink-secondary">
            No pilots match your current filter.
          </p>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setStatusFilter('all');
              setSearchQuery('');
            }}
          >
            Clear filters
          </Button>
        </div>
      ) : viewMode === 'table' ? (
        <PilotTable
          pilots={filteredPilots}
          characters={characters}
          configs={configs}
          nowMs={nowMs}
          density={tableDensity}
          sortBy={sortBy}
          onSortChange={setSortBy}
          onInspect={setSelectedCharacterId}
        />
      ) : (
        <div
          className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4"
          role="region"
          aria-label="Connected pilots"
        >
          {filteredPilots.map((pilot) => (
            <CharacterCard
              key={pilot.characterId}
              characterId={pilot.characterId}
              onInspect={setSelectedCharacterId}
            />
          ))}
        </div>
      )}

      <PilotDetailDrawer
        characterId={activeDrawerId}
        pilotIds={filteredPilots.map((pilot) => pilot.characterId)}
        onSelectPilot={setSelectedCharacterId}
        onRemovePilot={(removedId) => CharacterService.removeAndReload(removedId)}
        onClose={() => setSelectedCharacterId(null)}
      />
    </div>
  );
};
