import React from 'react';
import { PilotTable } from '../components/PilotTable';
import { CockpitProvider } from '../components/cockpit/CockpitContext';
import { DockedPilotInspector } from '../components/cockpit/DockedPilotInspector';
import { SeverityFilterTabs } from '../components/cockpit/SeverityFilterTabs';
import { useCockpit, useOptionalCockpit } from '../components/cockpit/useCockpit';
import { Button } from '../components/ui/Button';
import { type RouteMetadata, useDocumentMetadata } from '../lib/routeMetadata';
import type { FleetSortKey } from '../utils/fleetSummary';

export const metadata: RouteMetadata = {
  title: 'Fleet Matrix | Clone Bay (Unofficial)',
  description:
    'Full-viewport multibox fleet telemetry matrix across all connected EVE Online pilots.',
  alternates: { canonical: '/fleet' },
};

const SORT_LABELS: ReadonlyArray<{ id: FleetSortKey; label: string }> = [
  { id: 'alerts', label: 'Priority' },
  { id: 'timer', label: 'Soonest' },
  { id: 'isk', label: 'ISK' },
  { id: 'name', label: 'Name' },
];

const FleetMatrixContent: React.FC = () => {
  const {
    characters,
    configs,
    filteredPilots,
    nowMs,
    statusFilter,
    setStatusFilter,
    sortBy,
    setSortBy,
    tableDensity,
    setTableDensity,
    searchQuery,
    setSearchQuery,
    selectedPilotId,
    selectPilot,
  } = useCockpit();

  const hasActiveFilters = statusFilter !== 'all' || searchQuery.trim().length > 0;

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row lg:overflow-hidden">
      <div className="flex-1 min-w-0 min-h-0 flex flex-col lg:overflow-hidden">
        <div className="shrink-0 px-5 pt-4 pb-2 border-b border-line/60 flex flex-wrap items-baseline justify-between gap-3">
          <div className="flex flex-wrap items-baseline gap-5">
            <h1 className="font-sans text-lg font-semibold tracking-tight text-ink-primary">
              Fleet Matrix
            </h1>
            <SeverityFilterTabs />
          </div>

          <div className="flex flex-wrap items-center gap-4 font-sans text-xs">
            <div role="group" aria-label="Sort fleet" className="inline-flex items-center gap-2.5">
              {SORT_LABELS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={sortBy === item.id}
                  onClick={() => setSortBy(item.id)}
                  className={`min-h-[28px] border-b-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    sortBy === item.id
                      ? 'border-b-accent text-ink-primary font-medium'
                      : 'border-b-transparent text-ink-muted hover:text-ink-primary'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div role="group" aria-label="Row density" className="inline-flex items-center gap-2.5 pl-3 border-l border-line/60">
              {(['triage', 'expanded'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={tableDensity === mode}
                  onClick={() => setTableDensity(mode)}
                  className={`min-h-[28px] capitalize border-b-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    tableDensity === mode
                      ? 'border-b-accent text-ink-primary font-medium'
                      : 'border-b-transparent text-ink-muted hover:text-ink-primary'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto cb-scroll px-2 py-2">
          {filteredPilots.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="font-sans text-sm text-ink-secondary">
                No pilots match your current filter.
              </p>
              {hasActiveFilters && (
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
              )}
            </div>
          ) : (
            <PilotTable
              pilots={filteredPilots}
              characters={characters}
              configs={configs}
              nowMs={nowMs}
              density={tableDensity}
              sortBy={sortBy}
              selectedPilotId={selectedPilotId}
              onSortChange={setSortBy}
              onInspect={(id) => selectPilot(id, true)}
            />
          )}
        </div>
      </div>

      <DockedPilotInspector />
    </div>
  );
};

export default function FleetMatrixPage() {
  useDocumentMetadata(metadata);
  const cockpit = useOptionalCockpit();

  if (cockpit?.isInsideCockpit) {
    return <FleetMatrixContent />;
  }

  return (
    <CockpitProvider>
      <FleetMatrixContent />
    </CockpitProvider>
  );
}
