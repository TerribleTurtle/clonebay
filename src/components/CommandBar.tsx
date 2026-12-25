import React from 'react';
import type { FleetSortKey, FleetSummaryTotals } from '../utils/fleetSummary';
import { formatCompactIsk, formatRelativeTime } from '../utils/formatters';
import { Button } from './ui/Button';

export type DashboardViewMode = 'cards' | 'table';

export interface CommandBarProps {
  totals: FleetSummaryTotals;
  isMockMode: boolean;
  lastPolled: number | null;
  nowMs: number;
  sortBy: FleetSortKey;
  viewMode: DashboardViewMode;
  onSortChange: (sort: FleetSortKey) => void;
  onViewModeChange: (mode: DashboardViewMode) => void;
  onRefresh: () => void;
  onAddPilot: () => void;
  onToggleDemo: () => void;
}

const SORT_OPTIONS: ReadonlyArray<{ value: FleetSortKey; label: string }> = [
  { value: 'alerts', label: 'Alert-First' },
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
  onSortChange,
  onViewModeChange,
  onRefresh,
  onAddPilot,
  onToggleDemo,
}) => {
  const updatedLabel = formatRelativeTime(lastPolled, nowMs);

  return (
    <section
      aria-label="Fleet command bar"
      className="border border-eve-border bg-eve-panel p-3 sm:p-4 mb-4 flex flex-col gap-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* Left: Fleet Status Telemetry Summary */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 font-mono text-xs tabular-nums">
          <span
            className={`px-2 py-1 border uppercase tracking-wider font-semibold ${
              isMockMode
                ? 'border-status-yellow/60 bg-status-yellow/10 text-status-yellow'
                : 'border-eve-border bg-eve-void text-zinc-300'
            }`}
          >
            {isMockMode ? 'Demo Fleet' : 'Live Fleet'}
          </span>

          <div className="flex items-center gap-1.5" aria-label="Fleet status summary">
            <span className="border border-status-red/50 bg-status-red/10 px-2 py-1 text-status-red font-semibold">
              {totals.redPilots} Red
            </span>
            <span className="border border-status-yellow/50 bg-status-yellow/10 px-2 py-1 text-status-yellow font-semibold">
              {totals.yellowPilots} Yellow
            </span>
            <span className="border border-status-green/50 bg-status-green/10 px-2 py-1 text-status-green font-semibold">
              {totals.greenPilots} Green
            </span>
          </div>

          <div
            className="border border-eve-border bg-eve-void px-2.5 py-1 text-zinc-300"
            title={`${totals.totalIsk.toLocaleString()} ISK`}
          >
            <span className="text-zinc-500 mr-1.5">TOTAL ISK</span>
            <span className="text-status-yellow font-semibold">
              {formatCompactIsk(totals.totalIsk)}
            </span>
          </div>

          <div className="flex items-center gap-2 text-zinc-400">
            <span>Updated {updatedLabel}</span>
            <button
              type="button"
              onClick={onRefresh}
              className="border border-eve-border bg-eve-void px-2.5 py-1 text-[11px] uppercase tracking-wider text-zinc-200 hover:border-status-cyan/60 hover:text-status-cyan transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-status-cyan min-h-[32px]"
            >
              Refresh Now
            </button>
          </div>
        </div>

        {/* Right: Controls & Mode Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-zinc-400">
            <span className="sr-only">Sort pilots</span>
            <select
              aria-label="Sort pilots"
              value={sortBy}
              onChange={(event) => {
                const value = event.target.value;
                if (value === 'alerts' || value === 'name' || value === 'isk') {
                  onSortChange(value);
                }
              }}
              className="border border-eve-border bg-eve-void px-2.5 py-1.5 font-mono text-xs text-zinc-200 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-status-cyan min-h-[36px]"
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  Sort: {option.label}
                </option>
              ))}
            </select>
          </label>

          <div
            role="group"
            aria-label="Dashboard view mode"
            className="inline-flex border border-eve-border bg-eve-void font-mono text-xs"
          >
            <button
              type="button"
              aria-pressed={viewMode === 'cards'}
              onClick={() => onViewModeChange('cards')}
              className={`px-3 py-1.5 uppercase tracking-wider transition-colors min-h-[36px] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-status-cyan ${
                viewMode === 'cards'
                  ? 'bg-eve-tactical text-status-cyan font-semibold'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Cards
            </button>
            <button
              type="button"
              aria-pressed={viewMode === 'table'}
              onClick={() => onViewModeChange('table')}
              className={`px-3 py-1.5 uppercase tracking-wider border-l border-eve-border transition-colors min-h-[36px] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-status-cyan ${
                viewMode === 'table'
                  ? 'bg-eve-tactical text-status-cyan font-semibold'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Table
            </button>
          </div>

          {!isMockMode && (
            <Button
              type="button"
              variant="success"
              onClick={onAddPilot}
              className="px-3 py-1.5 text-xs min-h-[36px]"
            >
              Add Pilot
            </Button>
          )}

          <Button
            type="button"
            variant={isMockMode ? 'warning' : 'default'}
            onClick={onToggleDemo}
            className="px-3 py-1.5 text-xs min-h-[36px]"
          >
            {isMockMode ? 'Exit Demo' : 'Demo Fleet'}
          </Button>
        </div>
      </div>
    </section>
  );
};
