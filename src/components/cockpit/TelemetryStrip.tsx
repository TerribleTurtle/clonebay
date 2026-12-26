import React from 'react';
import { Link, usePathname } from '../../lib/navigation';
import type { FleetStatusFilter } from '../../utils/fleetSummary';
import {
  formatCompactIsk,
  formatCompactSp,
  formatLiveCountdown,
} from '../../utils/formatters';
import { isWorkbenchRoute, resolveRouteTitle } from './cockpitConfig';
import { useCockpit } from './useCockpit';

const FILTER_OPTIONS: ReadonlyArray<{ id: FleetStatusFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'red', label: 'Red' },
  { id: 'yellow', label: 'Warn' },
  { id: 'green', label: 'OK' },
];

export const TelemetryStrip: React.FC = () => {
  const pathname = usePathname();
  const isWorkbench = isWorkbenchRoute(pathname);
  const routeTitle = resolveRouteTitle(pathname);
  const {
    isMockMode,
    isPreviewMode,
    totals,
    totalSp,
    nextUp,
    nowMs,
    statusFilter,
    setStatusFilter,
    searchQuery,
    setSearchQuery,
    searchInputRef,
    selectPilot,
    refreshFleet,
    toggleMockMode,
    addPilot,
  } = useCockpit();

  const filterCounts: Record<FleetStatusFilter, number> = {
    all: totals.totalPilots,
    red: totals.redPilots,
    yellow: totals.yellowPilots,
    green: totals.greenPilots,
  };

  return (
    <header className="min-h-[40px] shrink-0 bg-panel border-b border-line px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 font-mono text-xs tabular-nums">
      <div className="flex items-center gap-2.5 min-w-0">
        <Link
          href="/"
          className="md:hidden inline-flex items-center gap-1.5 text-accent font-semibold tracking-[0.14em] uppercase"
        >
          <svg
            className="w-3 h-3 shrink-0"
            viewBox="0 0 12 12"
            aria-hidden="true"
            focusable="false"
          >
            <polygon points="6,1 11,6 6,11 1,6" fill="currentColor" />
          </svg>
          <span translate="no" className="text-ink-primary">
            CLONE_BAY
          </span>
        </Link>

        <span className="hidden md:inline-block text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-primary truncate">
          {routeTitle}
        </span>

        {isWorkbench && (
          <div
            role="group"
            aria-label="Filter fleet by severity"
            className="inline-flex items-center border border-line bg-canvas rounded-sm overflow-hidden"
          >
            {FILTER_OPTIONS.map((opt) => {
              const active = statusFilter === opt.id;
              const toneClass =
                opt.id === 'red'
                  ? 'text-status-red'
                  : opt.id === 'yellow'
                    ? 'text-status-yellow'
                    : opt.id === 'green'
                      ? 'text-status-green'
                      : 'text-ink-primary';
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setStatusFilter(opt.id)}
                  className={`min-h-[28px] px-2 text-[11px] uppercase tracking-wider inline-flex items-center gap-1 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
                    active
                      ? 'bg-accent-tint text-accent font-semibold'
                      : 'text-ink-secondary hover:bg-elevated hover:text-ink-primary'
                  }`}
                >
                  <span>{opt.label}</span>
                  <span className={active ? 'text-accent' : toneClass}>
                    {filterCounts[opt.id]}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {isWorkbench && (
          <div className="relative flex items-center">
            <label htmlFor="cockpit-search" className="sr-only">
              Search pilots, systems, or role tags
            </label>
            <input
              ref={searchInputRef}
              id="cockpit-search"
              type="search"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search (/)"
              className="h-7 w-32 sm:w-44 px-2 bg-canvas border border-control rounded-sm text-[11px] text-ink-primary placeholder:text-ink-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            />
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 ml-auto">
        {isWorkbench && (
          <div className="hidden lg:flex items-center gap-3 px-2 border-x border-line text-[11px]">
            <span className="text-ink-muted">
              ISK <strong className="text-ink-primary font-semibold">{formatCompactIsk(totals.totalIsk)}</strong>
            </span>
            <span className="text-ink-muted">
              SP <strong className="text-ink-primary font-semibold">{formatCompactSp(totalSp)}</strong>
            </span>
            {nextUp && (
              <button
                type="button"
                onClick={() => selectPilot(nextUp.characterId, true)}
                title={`Inspect next expiry: ${nextUp.displayName} ${nextUp.label}`}
                className="inline-flex items-center gap-1.5 px-2 py-0.5 border border-control bg-canvas rounded-sm hover:border-accent transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                <span className="text-ink-muted uppercase text-[11px]">Next</span>
                <span
                  className={
                    nextUp.expiresAt <= nowMs || nextUp.severity === 'red'
                      ? 'text-status-red font-semibold'
                      : nextUp.severity === 'yellow'
                        ? 'text-status-yellow font-semibold'
                        : 'text-accent font-semibold'
                  }
                >
                  {nextUp.expiresAt <= nowMs ? 'DUE' : formatLiveCountdown(nextUp.expiresAt, nowMs)}
                </span>
                <span className="text-ink-secondary max-w-[110px] truncate">
                  {nextUp.displayName}
                </span>
              </button>
            )}
          </div>
        )}

        {isWorkbench && !isPreviewMode && (
          <button
            type="button"
            onClick={refreshFleet}
            className="h-7 px-2.5 border border-control bg-canvas rounded-sm text-[11px] uppercase tracking-wider text-ink-secondary hover:border-accent hover:text-ink-primary transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Sync
          </button>
        )}

        {isWorkbench && (
          <button
            type="button"
            onClick={addPilot}
            className="h-7 px-2.5 border border-accent bg-accent text-canvas font-semibold rounded-sm text-[11px] uppercase tracking-wider hover:bg-accent-hover transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            + Pilot
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            void toggleMockMode();
          }}
          className={`h-7 px-2.5 border rounded-sm text-[11px] uppercase tracking-wider transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
            isMockMode
              ? 'border-status-yellow text-status-yellow bg-status-yellow/10 font-semibold'
              : 'border-control bg-canvas text-ink-secondary hover:border-accent hover:text-ink-primary'
          }`}
        >
          {isMockMode ? 'Exit Demo' : 'Demo Worker'}
        </button>

        <Link
          href="/trust"
          className="hidden sm:inline-flex items-center gap-1.5 h-7 px-2 rounded-sm border border-line bg-canvas text-[11px] uppercase tracking-wider text-ink-secondary hover:border-control hover:text-ink-primary transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          <span className="inline-block w-1.5 h-1.5 bg-status-green" aria-hidden="true" />
          Local-only
        </Link>
      </div>
    </header>
  );
};
