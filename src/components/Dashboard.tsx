import React, { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useEsiWorkerManager } from '../hooks/useEsiWorkerManager';
import { useNowMs } from '../hooks/useNowMs';
import { useAppRouter } from '../lib/navigation';
import { CharacterService } from '../services/CharacterService';
import { useBoundStore } from '../store/useBoundStore';
import { useCharacterConfigStore } from '../store/useCharacterConfigStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { summarizeFleet, type FleetSortKey } from '../utils/fleetSummary';
import { logger } from '../utils/logger';
import { CharacterCard } from './CharacterCard';
import { CommandBar, type DashboardViewMode } from './CommandBar';
import { OnboardingHero } from './OnboardingHero';
import { PilotDetailDrawer } from './PilotDetailDrawer';
import { PilotTable } from './PilotTable';

const DEFAULT_DASHBOARD_TITLE = 'Clone Bay | Unofficial Multibox Command Center';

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
  const activeDrawerId =
    selectedCharacterId && selectedCharacterId in characters ? selectedCharacterId : null;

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
