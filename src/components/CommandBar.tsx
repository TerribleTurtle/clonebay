import React, { useEffect, useRef, useState } from 'react';
import type {
  DashboardViewMode,
  TableDensityMode,
} from '../store/useSettingsStore';
import type {
  FleetSortKey,
  FleetStatusFilter,
  FleetSummaryTotals,
  NextUpExpiry,
} from '../utils/fleetSummary';
import {
  formatCompactIsk,
  formatLiveCountdown,
  formatRelativeTime,
} from '../utils/formatters';
import { Button } from './ui/Button';
import { Input } from './ui/Input';
import { StatusGlyph } from './ui/StatusGlyph';

export type { DashboardViewMode };

const SYNC_FEEDBACK_MS = 600;

export interface CommandBarProps {
  totals: FleetSummaryTotals;
  isMockMode: boolean;
  lastPolled: number | null;
  nowMs: number;
  sortBy: FleetSortKey;
  viewMode: DashboardViewMode;
  tableDensity: TableDensityMode;
  statusFilter: FleetStatusFilter;
  searchQuery: string;
  nextUp: NextUpExpiry | null;
  searchInputRef?: React.Ref<HTMLInputElement>;
  onSortChange: (sort: FleetSortKey) => void;
  onViewModeChange: (mode: DashboardViewMode) => void;
  onTableDensityChange: (density: TableDensityMode) => void;
  onStatusFilterChange: (filter: FleetStatusFilter) => void;
  onSearchChange: (query: string) => void;
  onRefresh: () => void;
  onAddPilot: () => void;
  onToggleDemo: () => void;
  onInspectPilot: (characterId: string) => void;
}

const SORT_OPTIONS: ReadonlyArray<{ value: FleetSortKey; label: string }> = [
  { value: 'alerts', label: 'Alert-First' },
  { value: 'timer', label: 'Next Timer' },
  { value: 'name', label: 'Pilot Name' },
  { value: 'isk', label: 'Highest ISK' },
];

export const CommandBar: React.FC<CommandBarProps> = ({
  totals,
  isMockMode,
  lastPolled,
  nowMs,
  sortBy,
  viewMode,
  tableDensity,
  statusFilter,
  searchQuery,
  nextUp,
  searchInputRef,
  onSortChange,
  onViewModeChange,
  onTableDensityChange,
  onStatusFilterChange,
  onSearchChange,
  onRefresh,
  onAddPilot,
  onToggleDemo,
  onInspectPilot,
}) => {
  const [isSyncing, setIsSyncing] = useState(false);
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (syncTimerRef.current !== null) {
        clearTimeout(syncTimerRef.current);
      }
    };
  }, []);

  const handleRefreshClick = () => {
    onRefresh();
    setIsSyncing(true);
    if (syncTimerRef.current !== null) {
      clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = setTimeout(() => {
      setIsSyncing(false);
      syncTimerRef.current = null;
    }, SYNC_FEEDBACK_MS);
  };

  const toggleFilter = (target: 'red' | 'yellow' | 'green') => {
    onStatusFilterChange(statusFilter === target ? 'all' : target);
  };

  const updatedLabel = formatRelativeTime(lastPolled, nowMs);
  const hasActiveFilter = statusFilter !== 'all' || searchQuery.trim().length > 0;
  const nextUpCountdown =
    nextUp !== null
      ? nextUp.expiresAt <= nowMs
        ? 'Due now'
        : formatLiveCountdown(nextUp.expiresAt, nowMs)
      : null;

  return (
    <section
      aria-label="Fleet command bar"
      className="border border-line bg-panel rounded-none mb-4 divide-y divide-line"
    >
      <div className="p-3 sm:p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 font-mono text-xs tabular-nums">
            <span
              className={`px-2 py-1 border rounded-sm uppercase tracking-wider font-semibold ${
                isMockMode
                  ? 'border-accent/50 bg-accent-tint text-accent'
                  : 'border-line bg-canvas text-ink-secondary'
              }`}
            >
              {isMockMode ? 'Demo Fleet' : 'Live Fleet'}
            </span>

            <div className="flex items-center gap-1.5" role="group" aria-label="Filter by status">
              {(
                [
                  { id: 'red', count: totals.redPilots, label: 'Red', activeClass: 'border-status-red bg-status-red/15 text-status-red' },
                  { id: 'yellow', count: totals.yellowPilots, label: 'Yellow', activeClass: 'border-status-yellow bg-status-yellow/15 text-status-yellow' },
                  { id: 'green', count: totals.greenPilots, label: 'Green', activeClass: 'border-status-green bg-status-green/15 text-status-green' },
                ] as const
              ).map((item) => {
                const pressed = statusFilter === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={pressed}
                    onClick={() => toggleFilter(item.id)}
                    className={`inline-flex items-center gap-1.5 min-h-[36px] px-2.5 py-1 border rounded-sm font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                      pressed
                        ? item.activeClass
                        : 'border-control bg-canvas text-ink-primary hover:bg-elevated'
                    }`}
                  >
                    <StatusGlyph status={item.id} size="sm" />
                    <span>
                      {item.count} {item.label}
                    </span>
                  </button>
                );
              })}
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={() => {
                    onStatusFilterChange('all');
                    onSearchChange('');
                  }}
                  className="min-h-[36px] px-2 text-[11px] uppercase tracking-wider text-accent hover:text-accent-hover rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 pl-1 text-ink-secondary">
              <span className="text-[11px] uppercase tracking-wider text-ink-muted">Total ISK</span>
              <span
                className="text-ink-primary font-semibold"
                title={`${totals.totalIsk.toLocaleString()} ISK`}
              >
                {formatCompactIsk(totals.totalIsk)}
              </span>
              <span className="sr-only">{totals.totalIsk.toLocaleString()} ISK</span>
            </div>

            <div className="flex items-center gap-2 text-ink-secondary">
              <span>Updated {updatedLabel}</span>
              <Button size="sm" variant="secondary" loading={isSyncing} onClick={handleRefreshClick}>
                {isSyncing ? 'Syncing' : 'Refresh Now'}
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isMockMode && (
              <Button variant="primary" size="sm" onClick={onAddPilot}>
                Add Pilot
              </Button>
            )}
            <Button
              variant={isMockMode ? 'secondary' : 'ghost'}
              size="sm"
              onClick={onToggleDemo}
            >
              {isMockMode ? 'Exit Demo' : 'Demo Fleet'}
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-line/70">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Input
              {...(searchInputRef ? { ref: searchInputRef } : {})}
              id="pilot-search"
              name="pilotSearch"
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Filter pilot or system (/)"
              aria-label="Search pilots"
              className="min-h-[36px] py-1.5 text-xs font-mono"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="pilot-sort" className="flex items-center gap-1.5 font-mono text-xs text-ink-secondary">
              <span className="sr-only">Sort pilots</span>
              <select
                id="pilot-sort"
                name="pilotSort"
                aria-label="Sort pilots"
                value={sortBy}
                onChange={(event) => {
                  const value = event.target.value;
                  if (
                    value === 'alerts' ||
                    value === 'timer' ||
                    value === 'name' ||
                    value === 'isk'
                  ) {
                    onSortChange(value);
                  }
                }}
                className="min-h-[36px] border border-control bg-canvas rounded-sm px-2.5 py-1.5 font-mono text-xs text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              >
                {SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value} className="bg-panel text-ink-primary">
                    Sort: {option.label}
                  </option>
                ))}
              </select>
            </label>

            <div
              role="group"
              aria-label="Dashboard view mode"
              className="inline-flex border border-control bg-canvas rounded-sm font-mono text-xs overflow-hidden"
            >
              {(['cards', 'table'] as const).map((mode, idx) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={viewMode === mode}
                  onClick={() => onViewModeChange(mode)}
                  className={`px-3 py-1.5 uppercase tracking-wider min-h-[36px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
                    idx > 0 ? 'border-l border-control' : ''
                  } ${
                    viewMode === mode
                      ? 'bg-accent-tint text-accent font-semibold'
                      : 'text-ink-secondary hover:text-ink-primary hover:bg-elevated'
                  }`}
                >
                  {mode === 'cards' ? 'Cards' : 'Table'}
                </button>
              ))}
            </div>

            {viewMode === 'table' && (
              <div
                role="group"
                aria-label="Table row density"
                className="inline-flex border border-control bg-canvas rounded-sm font-mono text-xs overflow-hidden"
              >
                {(['triage', 'expanded'] as const).map((mode, idx) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={tableDensity === mode}
                    onClick={() => onTableDensityChange(mode)}
                    className={`px-2.5 py-1.5 uppercase tracking-wider min-h-[36px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
                      idx > 0 ? 'border-l border-control' : ''
                    } ${
                      tableDensity === mode
                        ? 'bg-accent-tint text-accent font-semibold'
                        : 'text-ink-secondary hover:text-ink-primary hover:bg-elevated'
                    }`}
                  >
                    {mode === 'triage' ? 'Triage' : 'Expanded'}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {nextUp && (
        <div className="px-3 sm:px-4 py-2 bg-canvas/60">
          <button
            type="button"
            onClick={() => onInspectPilot(nextUp.characterId)}
            className="w-full flex flex-wrap items-center justify-between gap-2 text-left font-mono text-xs rounded-sm py-0.5 hover:text-accent transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <span className="flex items-center gap-2 min-w-0">
              <StatusGlyph status={nextUp.severity} size="sm" />
              <span className="uppercase tracking-wider text-ink-muted shrink-0">Next Up</span>
              <span className="text-ink-primary font-semibold truncate">{nextUp.displayName}</span>
              <span className="text-ink-secondary truncate">· {nextUp.label}</span>
            </span>
            <span className="flex items-center gap-2 shrink-0 tabular-nums">
              <span
                className={
                  nextUp.expiresAt <= nowMs
                    ? 'text-status-red font-semibold'
                    : nextUp.severity === 'yellow'
                      ? 'text-status-yellow font-semibold'
                      : 'text-ink-primary'
                }
              >
                {nextUpCountdown}
              </span>
              <span className="text-accent uppercase tracking-wider text-[11px]">Inspect</span>
            </span>
          </button>
        </div>
      )}
    </section>
  );
};
