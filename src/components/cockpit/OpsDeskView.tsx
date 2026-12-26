import React, { useMemo, useState } from 'react';
import { Link } from '../../lib/navigation';
import {
  buildActionQueue,
  buildTimelineEvents,
  TIMELINE_WINDOW_24H,
  type TimelineWindowHours,
} from '../../utils/fleetWorkbench';
import { ActionQueue } from './ActionQueue';
import { DockedPilotInspector } from './DockedPilotInspector';
import { ExpiryTimeline } from './ExpiryTimeline';
import { OnboardingDock } from './OnboardingDock';
import { useCockpit } from './useCockpit';

export const OpsDeskView: React.FC = () => {
  const {
    characters,
    configs,
    pilots,
    filteredPilots,
    isMockMode,
    isPreviewMode,
    nowMs,
    statusFilter,
    setStatusFilter,
    searchQuery,
    setSearchQuery,
    selectedPilotId,
    selectPilot,
    toggleMockMode,
    addPilot,
  } = useCockpit();

  const [windowHours, setWindowHours] = useState<TimelineWindowHours>(TIMELINE_WINDOW_24H);

  const expiredPilots = useMemo(
    () =>
      isMockMode || isPreviewMode
        ? []
        : pilots.filter((pilot) => characters[pilot.characterId]?.authExpired),
    [isMockMode, isPreviewMode, pilots, characters]
  );

  const timelineView = useMemo(
    () => buildTimelineEvents(filteredPilots, characters, configs, nowMs, windowHours),
    [filteredPilots, characters, configs, nowMs, windowHours]
  );

  const actionGroups = useMemo(
    () => buildActionQueue(filteredPilots, characters, configs, nowMs),
    [filteredPilots, characters, configs, nowMs]
  );

  const hasActiveFilters = statusFilter !== 'all' || searchQuery.trim().length > 0;

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row lg:overflow-hidden">
      <div className="flex-1 min-w-0 min-h-0 flex flex-col lg:overflow-hidden">
        <div className="shrink-0 border-b border-line bg-bay px-4 py-2 flex items-center justify-between gap-2">
          <h1 className="font-sans text-base font-semibold tracking-tight text-ink-primary">
            Ops Desk
          </h1>
          <span className="font-mono text-[11px] text-ink-muted tabular-nums">
            {filteredPilots.length} pilots tracked
          </span>
        </div>

        {isPreviewMode && (
          <OnboardingDock
            onConnect={addPilot}
            onStartDemo={() => {
              void toggleMockMode();
            }}
          />
        )}

        {expiredPilots.length > 0 && (
          <section
            aria-label="Pilots requiring re-authentication"
            className="shrink-0 border-b border-status-yellow/60 bg-status-yellow/10 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2"
          >
            <div>
              <p className="font-mono text-xs font-semibold uppercase tracking-wider text-status-yellow">
                {expiredPilots.length}{' '}
                {expiredPilots.length === 1 ? 'pilot needs' : 'pilots need'} EVE SSO Re-Auth
              </p>
              <p className="font-sans text-xs text-ink-secondary">
                Use Switch Account on CCP&apos;s screen if a pilot belongs to another EVE account.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {expiredPilots.map((pilot) => (
                <Link
                  key={pilot.characterId}
                  href={`/auth/login?characterId=${encodeURIComponent(pilot.characterId)}`}
                  className="border border-status-yellow bg-canvas px-2.5 py-1 rounded-sm font-mono text-xs font-semibold text-status-yellow hover:bg-status-yellow/15 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  Re-Auth {pilot.displayName}
                </Link>
              ))}
            </div>
          </section>
        )}

        {isMockMode && pilots.length === 0 ? (
          <div
            className="flex-1 flex items-center justify-center p-6 font-mono text-xs text-ink-secondary"
            role="status"
            aria-live="polite"
          >
            Loading Demo Fleet...
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col lg:overflow-y-auto cb-scroll">
            <ExpiryTimeline
              view={timelineView}
              nowMs={nowMs}
              selectedPilotId={selectedPilotId}
              onWindowChange={setWindowHours}
              onSelectEvent={(ev) => selectPilot(ev.characterId, true)}
            />
            <ActionQueue
              groups={actionGroups}
              nowMs={nowMs}
              selectedPilotId={selectedPilotId}
              hasActiveFilters={hasActiveFilters}
              onSelectPilot={(id) => selectPilot(id, true)}
              onClearFilters={() => {
                setStatusFilter('all');
                setSearchQuery('');
              }}
            />
          </div>
        )}
      </div>

      <DockedPilotInspector />
    </div>
  );
};
