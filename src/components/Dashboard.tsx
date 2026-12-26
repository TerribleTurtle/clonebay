import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { toast } from '../hooks/use-toast';
import { useEsiWorkerManager } from '../hooks/useEsiWorkerManager';
import { useNowMs } from '../hooks/useNowMs';
import { Link, useAppRouter } from '../lib/navigation';
import { CharacterService } from '../services/CharacterService';
import { useBoundStore } from '../store/useBoundStore';
import { useCharacterConfigStore } from '../store/useCharacterConfigStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { summarizeFleet, type FleetSortKey } from '../utils/fleetSummary';
import { logger } from '../utils/logger';
import { consumeAuthFeedback } from '../utils/PkceStorage';
import { CharacterCard } from './CharacterCard';
import { CommandBar, type DashboardViewMode } from './CommandBar';
import { OnboardingHero } from './OnboardingHero';
import { PilotDetailDrawer } from './PilotDetailDrawer';
import { PilotTable } from './PilotTable';

const DEFAULT_DASHBOARD_TITLE = 'Clone Bay | Unofficial Multibox Command Center';
const AUTH_WARNING_TOAST_MS = 9000;

const subscribeNoop = () => () => {};
const getClientMountedSnapshot = () => true;
const getServerMountedSnapshot = () => false;

export const Dashboard: React.FC = () => {
  const characters = useBoundStore((state) => state.characters);
  const lastPolled = useBoundStore((state) => state.lastPolled);
  const configs = useCharacterConfigStore((state) => state.configs);
  const isMockMode = useSettingsStore((state) => state.isMockMode);
  const walletRedThreshold = useSettingsStore((state) => state.walletRedThreshold);
  const walletYellowThreshold = useSettingsStore((state) => state.walletYellowThreshold);
  const mounted = useSyncExternalStore(
    subscribeNoop,
    getClientMountedSnapshot,
    getServerMountedSnapshot
  );
  const router = useAppRouter();

  const [viewMode, setViewMode] = useState<DashboardViewMode>('cards');
  const [sortBy, setSortBy] = useState<FleetSortKey>('alerts');
  const [selectedCharacterId, setSelectedCharacterId] = useState<string | null>(null);

  useEsiWorkerManager();

  const { pilots, totals } = useMemo(
    () =>
      summarizeFleet(
        characters,
        configs,
        walletRedThreshold,
        walletYellowThreshold,
        sortBy
      ),
    [characters, configs, walletRedThreshold, walletYellowThreshold, sortBy]
  );

  const nowMs = useNowMs(pilots.length > 0);
  const expiredPilots = useMemo(
    () => (isMockMode ? [] : pilots.filter((pilot) => characters[pilot.characterId]?.authExpired)),
    [isMockMode, pilots, characters]
  );
  const activeDrawerId =
    selectedCharacterId && selectedCharacterId in characters ? selectedCharacterId : null;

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
    if (totals.urgentCount > 0) {
      document.title = `(${totals.urgentCount}!) Clone Bay`;
    } else {
      document.title = DEFAULT_DASHBOARD_TITLE;
    }
    return () => {
      document.title = DEFAULT_DASHBOARD_TITLE;
    };
  }, [totals.urgentCount]);

  const toggleMockMode = async () => {
    try {
      setSelectedCharacterId(null);
      await CharacterService.toggleMockMode(isMockMode);
    } catch (error) {
      logger.error('[Dashboard] Failed to toggle mock mode:', error);
    }
  };

  const handleRefresh = () => {
    CharacterService.refreshFleet();
  };

  if (!mounted) {
    return (
      <div
        className="flex-1 flex items-center justify-center font-mono text-xs text-zinc-400 tabular-nums"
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
    <div className="flex-1 flex flex-col font-mono text-zinc-100 tabular-nums">
      <CommandBar
        totals={totals}
        isMockMode={isMockMode}
        lastPolled={lastPolled}
        nowMs={nowMs}
        sortBy={sortBy}
        viewMode={viewMode}
        onSortChange={setSortBy}
        onViewModeChange={setViewMode}
        onRefresh={handleRefresh}
        onAddPilot={() => router.push('/auth/login')}
        onToggleDemo={toggleMockMode}
      />

      {expiredPilots.length > 0 && (
        <section
          role="region"
          aria-label="Pilots requiring re-authentication"
          className="border border-status-yellow/60 bg-status-yellow/10 p-3 sm:p-4 mb-4 flex flex-col gap-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono text-xs font-semibold uppercase tracking-wider text-status-yellow">
                {expiredPilots.length}{' '}
                {expiredPilots.length === 1 ? 'pilot needs' : 'pilots need'} EVE SSO Re-Auth
              </p>
              <p className="font-sans text-xs text-zinc-300 mt-0.5">
                CCP keeps your last EVE account signed in. Use Switch Account on CCP&apos;s screen
                if a pilot is on a different account.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {expiredPilots.map((pilot) => (
                <Link
                  key={pilot.characterId}
                  href={`/auth/login?characterId=${encodeURIComponent(pilot.characterId)}`}
                  className="border border-status-yellow bg-eve-void px-3 py-1.5 font-mono text-xs font-semibold text-status-yellow hover:bg-status-yellow/20 transition-colors min-h-[36px] inline-flex items-center focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-status-yellow"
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
          className="border border-eve-border bg-eve-panel p-6 text-center text-xs text-zinc-400"
          role="status"
          aria-live="polite"
        >
          Loading Demo Fleet...
        </div>
      ) : viewMode === 'table' ? (
        <PilotTable
          pilots={pilots}
          characters={characters}
          nowMs={nowMs}
          onInspect={setSelectedCharacterId}
          onRemove={(removedId) => CharacterService.removeAndReload(removedId)}
        />
      ) : (
        <div
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 2xl:grid-cols-3 gap-4"
          role="region"
          aria-label="Connected pilots"
        >
          {pilots.map((pilot) => (
            <CharacterCard
              key={pilot.characterId}
              characterId={pilot.characterId}
              onInspect={setSelectedCharacterId}
              onRemove={(removedId) => CharacterService.removeAndReload(removedId)}
            />
          ))}
        </div>
      )}

      <PilotDetailDrawer
        characterId={activeDrawerId}
        onClose={() => setSelectedCharacterId(null)}
      />
    </div>
  );
};
