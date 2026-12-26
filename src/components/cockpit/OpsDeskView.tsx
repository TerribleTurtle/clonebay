import React, { useMemo } from 'react';
import { Link } from '../../lib/navigation';
import { formatCompactIsk, formatCompactSp } from '../../utils/formatters';
import { DockedPilotInspector } from './DockedPilotInspector';
import { OnboardingDock } from './OnboardingDock';
import { PilotOverviewCard } from './PilotOverviewCard';
import { SeverityFilterTabs } from './SeverityFilterTabs';
import { useCockpit } from './useCockpit';

export const OpsDeskView: React.FC = () => {
  const {
    characters,
    configs,
    pilots,
    filteredPilots,
    totals,
    totalSp,
    isMockMode,
    isPreviewMode,
    nowMs,
    statusFilter,
    setStatusFilter,
    searchQuery,
    setSearchQuery,
    selectedPilotId,
    inspectorOpen,
    selectPilot,
    toggleMockMode,
  } = useCockpit();

  const expiredPilots = useMemo(
    () =>
      isMockMode || isPreviewMode
        ? []
        : pilots.filter((pilot) => characters[pilot.characterId]?.authExpired),
    [isMockMode, isPreviewMode, pilots, characters]
  );

  const hasActiveFilters = statusFilter !== 'all' || searchQuery.trim().length > 0;

  return (
    <div className="w-full">
      {isPreviewMode && (
        <OnboardingDock
          onStartDemo={() => {
            void toggleMockMode();
          }}
        />
      )}

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4">
            <h1 className="font-sans text-xl font-semibold tracking-tight text-ink-primary">
              Fleet Overview
            </h1>
            <SeverityFilterTabs />
          </div>

          <div className="font-mono text-xs text-ink-secondary tabular-nums flex items-center gap-2">
            <span>
              <strong className="text-ink-primary font-medium">
                {formatCompactIsk(totals.totalIsk)}
              </strong>{' '}
              ISK
            </span>
            <span aria-hidden="true" className="text-ink-muted">
              ·
            </span>
            <span>
              <strong className="text-ink-primary font-medium">{formatCompactSp(totalSp)}</strong>{' '}
              SP
            </span>
          </div>
        </div>

        {expiredPilots.length > 0 && (
          <section
            aria-label="Pilots requiring re-authentication"
            className="border border-status-yellow/40 bg-status-yellow/10 rounded-sm px-4 py-3 flex flex-wrap items-center justify-between gap-3"
          >
            <div>
              <p className="font-sans text-xs font-medium text-status-yellow">
                {expiredPilots.length}{' '}
                {expiredPilots.length === 1 ? 'pilot needs' : 'pilots need'} EVE SSO Re-Auth
              </p>
              <p className="font-sans text-xs text-ink-secondary mt-0.5">
                Use Switch Account on CCP&apos;s screen if a pilot belongs to another EVE account.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {expiredPilots.map((pilot) => (
                <Link
                  key={pilot.characterId}
                  href={`/auth/login?characterId=${encodeURIComponent(pilot.characterId)}`}
                  className="text-xs font-medium text-status-yellow underline underline-offset-4 hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
                >
                  Re-Auth {pilot.displayName}
                </Link>
              ))}
            </div>
          </section>
        )}

        {isMockMode && pilots.length === 0 ? (
          <div
            className="py-16 text-center font-mono text-xs text-ink-secondary"
            role="status"
            aria-live="polite"
          >
            Loading Demo Fleet...
          </div>
        ) : filteredPilots.length === 0 ? (
          <div className="py-16 text-center space-y-3 border border-line/60 bg-panel/40 rounded-sm">
            <p className="font-sans text-sm text-ink-secondary">
              No pilots match the current filter.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('all');
                  setSearchQuery('');
                }}
                className="font-sans text-xs font-medium text-accent hover:text-accent-hover underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <section aria-label="Pilot status cards">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredPilots.map((pilot) => {
                const status = characters[pilot.characterId];
                if (!status) return null;
                return (
                  <PilotOverviewCard
                    key={pilot.characterId}
                    pilot={pilot}
                    status={status}
                    config={configs[pilot.characterId]}
                    nowMs={nowMs}
                    isMockOrPreview={isMockMode || isPreviewMode}
                    isSelected={inspectorOpen && pilot.characterId === selectedPilotId}
                    onSelect={(id) => selectPilot(id, true)}
                  />
                );
              })}
            </div>
          </section>
        )}
      </div>

      <DockedPilotInspector />
    </div>
  );
};
