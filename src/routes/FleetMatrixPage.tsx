import React from 'react';
import { PilotTable } from '../components/PilotTable';
import { CockpitProvider } from '../components/cockpit/CockpitContext';
import { DockedPilotInspector } from '../components/cockpit/DockedPilotInspector';
import { OnboardingDock } from '../components/cockpit/OnboardingDock';
import { useCockpit, useOptionalCockpit } from '../components/cockpit/useCockpit';
import { Button } from '../components/ui/Button';
import { type RouteMetadata, useDocumentMetadata } from '../lib/routeMetadata';
import { useSettingsStore } from '../store/useSettingsStore';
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
    isPreviewMode,
    nowMs,
    statusFilter,
    setStatusFilter,
    searchQuery,
    setSearchQuery,
    selectedPilotId,
    selectPilot,
    addPilot,
    toggleMockMode,
  } = useCockpit();

  const sortBy = useSettingsStore((state) => state.sortBy);
  const setSortBy = useSettingsStore((state) => state.setSortBy);
  const tableDensity = useSettingsStore((state) => state.tableDensity);
  const setTableDensity = useSettingsStore((state) => state.setTableDensity);

  const hasActiveFilters = statusFilter !== 'all' || searchQuery.trim().length > 0;

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row lg:overflow-hidden">
      <div className="flex-1 min-w-0 min-h-0 flex flex-col lg:overflow-hidden">
        {isPreviewMode && (
          <OnboardingDock
            onConnect={addPilot}
            onStartDemo={() => {
              void toggleMockMode();
            }}
          />
        )}

        <div className="shrink-0 border-b border-line bg-bay px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
          <div className="flex items-center gap-3">
            <h1 className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-primary">
              Fleet Matrix
            </h1>
            <span className="text-[11px] text-ink-muted tabular-nums">
              {filteredPilots.length} pilots visible
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div role="group" aria-label="Sort fleet" className="inline-flex border border-line bg-canvas rounded-sm overflow-hidden">
              {SORT_LABELS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={sortBy === item.id}
                  onClick={() => setSortBy(item.id)}
                  className={`h-7 px-2 text-[11px] uppercase tracking-wider transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
                    sortBy === item.id
                      ? 'bg-accent-tint text-accent font-semibold'
                      : 'text-ink-secondary hover:bg-elevated hover:text-ink-primary'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div role="group" aria-label="Row density" className="inline-flex border border-line bg-canvas rounded-sm overflow-hidden">
              {(['triage', 'expanded'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={tableDensity === mode}
                  onClick={() => setTableDensity(mode)}
                  className={`h-7 px-2 text-[11px] uppercase tracking-wider transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
                    tableDensity === mode
                      ? 'bg-accent-tint text-accent font-semibold'
                      : 'text-ink-secondary hover:bg-elevated hover:text-ink-primary'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto cb-scroll">
          {filteredPilots.length === 0 ? (
            <div className="p-8 text-center space-y-3">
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
