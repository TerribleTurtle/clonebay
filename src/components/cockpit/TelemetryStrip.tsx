import React from 'react';
import { Link, usePathname } from '../../lib/navigation';
import {
  formatCompactIsk,
  formatCompactSp,
  formatLiveCountdown,
} from '../../utils/formatters';
import { isWorkbenchRoute, resolveRouteTitle } from './cockpitConfig';
import { useCockpit } from './useCockpit';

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
    searchQuery,
    setSearchQuery,
    searchInputRef,
    desktopInspectorOpen,
    setDesktopInspectorOpen,
    selectPilot,
    refreshFleet,
    toggleMockMode,
    addPilot,
  } = useCockpit();

  return (
    <header className="min-h-[44px] shrink-0 bg-canvas border-b border-line/70 px-4 py-1.5 flex flex-wrap items-center justify-between gap-3 font-mono text-xs tabular-nums">
      <div className="flex items-center gap-4 min-w-0">
        <Link
          href="/"
          className="md:hidden inline-flex items-center gap-1.5 text-accent font-semibold tracking-[0.12em] uppercase"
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

        {!isWorkbench && (
          <span className="hidden md:inline-block font-sans text-xs font-medium text-ink-secondary">
            {routeTitle}
          </span>
        )}

        {isWorkbench && (
          <div className="hidden md:flex items-center gap-4 text-xs">
            <span className="text-ink-muted">
              <strong className="text-ink-primary font-medium">{formatCompactIsk(totals.totalIsk)}</strong>{' '}
              ISK
            </span>
            <span className="text-ink-muted">
              <strong className="text-ink-primary font-medium">{formatCompactSp(totalSp)}</strong> SP
            </span>
            {nextUp && (
              <button
                type="button"
                onClick={() => selectPilot(nextUp.characterId, true)}
                title={`Inspect next expiry: ${nextUp.displayName} ${nextUp.label}`}
                className="hidden lg:inline-flex items-center gap-1.5 text-xs text-ink-secondary hover:text-ink-primary transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded-sm"
              >
                <span className="text-ink-muted">Next</span>
                <span
                  className={
                    nextUp.expiresAt <= nowMs || nextUp.severity === 'red'
                      ? 'text-status-red font-medium'
                      : nextUp.severity === 'yellow'
                        ? 'text-status-yellow font-medium'
                        : 'text-ink-primary font-medium'
                  }
                >
                  {nextUp.expiresAt <= nowMs ? 'DUE' : formatLiveCountdown(nextUp.expiresAt, nowMs)}
                </span>
                <span className="font-sans text-ink-secondary max-w-[130px] truncate">
                  {nextUp.displayName}
                </span>
              </button>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center gap-2.5 ml-auto">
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
              placeholder="Search pilots (/)"
              className="h-8 w-36 sm:w-52 px-2.5 bg-panel/80 border border-line rounded-sm font-sans text-xs text-ink-primary placeholder:text-ink-muted focus-visible:outline-none focus-visible:border-control focus-visible:ring-1 focus-visible:ring-accent"
            />
          </div>
        )}

        {isWorkbench && !isPreviewMode && (
          <button
            type="button"
            onClick={refreshFleet}
            className="h-8 px-2.5 rounded-sm font-sans text-xs text-ink-secondary hover:text-ink-primary hover:bg-panel transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Sync
          </button>
        )}

        {isMockMode && (
          <button
            type="button"
            onClick={() => {
              void toggleMockMode();
            }}
            className="h-8 px-2.5 rounded-sm font-sans text-xs text-status-yellow hover:bg-status-yellow/10 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Exit Demo
          </button>
        )}

        {isWorkbench && !desktopInspectorOpen && (
          <button
            type="button"
            onClick={() => setDesktopInspectorOpen(true)}
            className="hidden lg:inline-flex items-center h-8 px-2.5 rounded-sm font-sans text-xs text-ink-secondary hover:text-ink-primary hover:bg-panel transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Inspector
          </button>
        )}

        {isWorkbench && (
          <button
            type="button"
            onClick={addPilot}
            className="h-8 px-3 bg-accent text-canvas font-sans font-medium rounded-sm text-xs hover:bg-accent-hover transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            Connect Pilot
          </button>
        )}
      </div>
    </header>
  );
};
