import React, { useMemo, useState } from 'react';
import { CockpitProvider } from '../components/cockpit/CockpitContext';
import { DockedPilotInspector } from '../components/cockpit/DockedPilotInspector';
import { OnboardingDock } from '../components/cockpit/OnboardingDock';
import { useCockpit, useOptionalCockpit } from '../components/cockpit/useCockpit';
import { StatusGlyph } from '../components/ui/StatusGlyph';
import { type RouteMetadata, useDocumentMetadata } from '../lib/routeMetadata';
import {
  buildPiColonyRows,
  type PiColonyRow,
  type PiUrgencyBucket,
} from '../utils/fleetWorkbench';
import { formatLiveCountdown } from '../utils/formatters';

export const metadata: RouteMetadata = {
  title: 'PI Colonies | Clone Bay (Unofficial)',
  description: 'Cross-alt Planetary Interaction extractor depletion and colony urgency board.',
  alternates: { canonical: '/pi' },
};

type GroupMode = 'urgency' | 'pilot';
type BucketFilter = 'all' | PiUrgencyBucket;

const PERCENT_MAX = 100;

const BUCKET_LABELS: Readonly<Record<PiUrgencyBucket, string>> = {
  expired: 'Expired / Stopped',
  under4h: 'Expiring < 4 Hours',
  under24h: 'Expiring < 24 Hours',
  healthy: 'Healthy (> 24 Hours)',
};

const BUCKET_ORDER: readonly PiUrgencyBucket[] = ['expired', 'under4h', 'under24h', 'healthy'];

function statusBarColor(row: PiColonyRow): string {
  if (row.status === 'Red') return 'bg-status-red';
  if (row.status === 'Yellow') return 'bg-status-yellow';
  return 'bg-status-green';
}

const PiColonyRowButton: React.FC<{
  row: PiColonyRow;
  nowMs: number;
  isSelected: boolean;
  onSelect: (charId: string) => void;
}> = ({ row, nowMs, isSelected, onSelect }) => {
  const glyph = row.status === 'Red' ? 'red' : row.status === 'Yellow' ? 'yellow' : 'green';
  const countdown =
    row.expiresAt === null || row.expiresAt <= nowMs
      ? 'EXPIRED'
      : formatLiveCountdown(row.expiresAt, nowMs);

  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(row.characterId)}
        aria-current={isSelected ? 'true' : undefined}
        className={`w-full text-left px-3 py-2.5 grid grid-cols-1 md:grid-cols-[minmax(160px,1.2fr)_minmax(160px,1.2fr)_minmax(140px,1fr)_auto] items-center gap-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
          isSelected
            ? 'bg-accent-tint border-l-2 border-l-accent'
            : 'hover:bg-elevated border-l-2 border-l-transparent'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <StatusGlyph status={glyph} size="sm" quiet={glyph === 'green'} />
          <span className="font-sans text-xs font-semibold text-ink-primary truncate">
            {row.displayName}
          </span>
          {row.roleTag && (
            <span className="px-1.5 py-0.5 bg-canvas border border-line text-[11px] text-accent rounded-sm shrink-0">
              {row.roleTag}
            </span>
          )}
        </div>

        <div className="min-w-0">
          <span className="text-ink-primary font-semibold">{row.planetName}</span>
          <span className="text-ink-muted">
            {' '}
            · {row.systemName}
            {row.planetType ? ` (${row.planetType})` : ''}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="cb-depletion-track flex-1" aria-hidden="true">
            <div
              className={`cb-depletion-fill ${statusBarColor(row)}`}
              style={{ transform: `scaleX(${row.depletionPct / PERCENT_MAX})` }}
            />
          </div>
          <span className="text-[11px] text-ink-muted w-8 text-right">{row.depletionPct}%</span>
        </div>

        <div className="text-right">
          <span
            className={
              row.status === 'Red'
                ? 'text-status-red font-semibold'
                : row.status === 'Yellow'
                  ? 'text-status-yellow font-semibold'
                  : 'text-ink-secondary'
            }
          >
            {countdown}
          </span>
        </div>
      </button>
    </li>
  );
};

const PiColoniesContent: React.FC = () => {
  const {
    characters,
    configs,
    filteredPilots,
    isPreviewMode,
    nowMs,
    selectedPilotId,
    selectPilot,
    addPilot,
    toggleMockMode,
  } = useCockpit();

  const [groupBy, setGroupBy] = useState<GroupMode>('urgency');
  const [bucketFilter, setBucketFilter] = useState<BucketFilter>('all');

  const board = useMemo(
    () => buildPiColonyRows(filteredPilots, characters, configs, nowMs),
    [filteredPilots, characters, configs, nowMs]
  );

  const visibleRows = useMemo(
    () => (bucketFilter === 'all' ? board.rows : board.rows.filter((r) => r.bucket === bucketFilter)),
    [board.rows, bucketFilter]
  );

  const pilotGroups = useMemo(() => {
    const grouped = new Map<string, { label: string; rows: PiColonyRow[] }>();
    for (const row of visibleRows) {
      const existing = grouped.get(row.characterId);
      if (existing) existing.rows.push(row);
      else grouped.set(row.characterId, { label: row.displayName, rows: [row] });
    }
    return Array.from(grouped.entries());
  }, [visibleRows]);

  const kpis: ReadonlyArray<{ id: BucketFilter; label: string; count: number; tone: string }> = [
    { id: 'expired', label: 'Expired', count: board.totals.expired, tone: 'text-status-red' },
    { id: 'under4h', label: '< 4h', count: board.totals.under4h, tone: 'text-status-yellow' },
    { id: 'under24h', label: '< 24h', count: board.totals.under24h, tone: 'text-accent' },
    { id: 'healthy', label: 'Healthy', count: board.totals.healthy, tone: 'text-status-green' },
  ];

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

        <div className="shrink-0 border-b border-line bg-bay px-4 py-3 space-y-2.5 font-mono text-xs tabular-nums">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <h1 className="font-sans text-base font-semibold tracking-tight text-ink-primary">
                PI Colonies
              </h1>
              <span className="text-[11px] text-ink-muted">{board.totals.total} colonies</span>
            </div>

            <div role="group" aria-label="Group colonies" className="inline-flex border border-line bg-canvas rounded-sm overflow-hidden">
              {(
                [
                  { id: 'urgency', label: 'By Urgency' },
                  { id: 'pilot', label: 'By Pilot' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={groupBy === opt.id}
                  onClick={() => setGroupBy(opt.id)}
                  className={`h-7 px-2.5 text-[11px] uppercase tracking-wider transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
                    groupBy === opt.id
                      ? 'bg-accent-tint text-accent font-semibold'
                      : 'text-ink-secondary hover:bg-elevated hover:text-ink-primary'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="group" aria-label="Filter colonies by urgency">
            {kpis.map((kpi) => {
              const active = bucketFilter === kpi.id;
              return (
                <button
                  key={kpi.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setBucketFilter(active ? 'all' : kpi.id)}
                  className={`border p-2.5 rounded-sm text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent ${
                    active ? 'border-accent bg-accent-tint' : 'border-line bg-panel hover:border-control'
                  }`}
                >
                  <span className="block text-[11px] uppercase tracking-wider text-ink-muted">
                    {kpi.label}
                  </span>
                  <span className={`block text-base font-semibold mt-0.5 ${kpi.tone}`}>
                    {kpi.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto cb-scroll p-4 space-y-5 font-mono text-xs tabular-nums">
          {visibleRows.length === 0 ? (
            <p className="font-sans text-sm text-ink-secondary text-center py-8">
              No Planetary Interaction colonies match this view.
            </p>
          ) : groupBy === 'urgency' ? (
            BUCKET_ORDER.map((bucket) => {
              const rows = visibleRows.filter((row) => row.bucket === bucket);
              if (rows.length === 0) return null;
              return (
                <section key={bucket} aria-label={BUCKET_LABELS[bucket]} className="space-y-2">
                  <div className="flex items-center justify-between border-b border-line pb-1">
                    <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-primary">
                      {BUCKET_LABELS[bucket]}
                    </h2>
                    <span className="text-[11px] text-ink-muted">{rows.length}</span>
                  </div>
                  <ul className="divide-y divide-line border border-line bg-panel">
                    {rows.map((row) => (
                      <PiColonyRowButton
                        key={row.id}
                        row={row}
                        nowMs={nowMs}
                        isSelected={row.characterId === selectedPilotId}
                        onSelect={(id) => selectPilot(id, true)}
                      />
                    ))}
                  </ul>
                </section>
              );
            })
          ) : (
            pilotGroups.map(([charId, group]) => (
              <section key={charId} aria-label={group.label} className="space-y-2">
                <div className="flex items-center justify-between border-b border-line pb-1">
                  <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-primary">
                    {group.label}
                  </h2>
                  <span className="text-[11px] text-ink-muted">{group.rows.length} colonies</span>
                </div>
                <ul className="divide-y divide-line border border-line bg-panel">
                  {group.rows.map((row) => (
                    <PiColonyRowButton
                      key={row.id}
                      row={row}
                      nowMs={nowMs}
                      isSelected={row.characterId === selectedPilotId}
                      onSelect={(id) => selectPilot(id, true)}
                    />
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>
      </div>

      <DockedPilotInspector />
    </div>
  );
};

export default function PiColoniesPage() {
  useDocumentMetadata(metadata);
  const cockpit = useOptionalCockpit();

  if (cockpit?.isInsideCockpit) {
    return <PiColoniesContent />;
  }

  return (
    <CockpitProvider>
      <PiColoniesContent />
    </CockpitProvider>
  );
}
