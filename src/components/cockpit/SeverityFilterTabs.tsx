import React from 'react';
import type { FleetStatusFilter } from '../../utils/fleetSummary';
import { useCockpit } from './useCockpit';

const FILTER_OPTIONS: ReadonlyArray<{ id: FleetStatusFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'red', label: 'Urgent' },
  { id: 'yellow', label: 'Warn' },
  { id: 'green', label: 'OK' },
];

export const SeverityFilterTabs: React.FC = () => {
  const { totals, statusFilter, setStatusFilter } = useCockpit();
  const counts: Record<FleetStatusFilter, number> = {
    all: totals.totalPilots,
    red: totals.redPilots,
    yellow: totals.yellowPilots,
    green: totals.greenPilots,
  };

  return (
    <div
      role="group"
      aria-label="Filter fleet by severity"
      className="inline-flex flex-wrap items-center gap-1.5 font-sans text-xs tabular-nums"
    >
      {FILTER_OPTIONS.map((opt) => {
        const active = statusFilter === opt.id;
        const countTone =
          opt.id === 'red' && counts.red > 0
            ? 'text-status-red'
            : opt.id === 'yellow' && counts.yellow > 0
              ? 'text-status-yellow'
              : 'text-ink-muted';
        return (
          <button
            key={opt.id}
            type="button"
            aria-pressed={active}
            onClick={() => setStatusFilter(opt.id)}
            className={`h-8 px-2.5 inline-flex items-center gap-1.5 rounded-sm border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
              active
                ? 'bg-panel border-control text-ink-primary font-medium'
                : 'border-transparent text-ink-secondary hover:text-ink-primary hover:bg-panel/50'
            }`}
          >
            <span>{opt.label}</span>
            <span className={`font-mono text-[11px] ${active ? 'text-ink-primary' : countTone}`}>
              {counts[opt.id]}
            </span>
          </button>
        );
      })}
    </div>
  );
};
