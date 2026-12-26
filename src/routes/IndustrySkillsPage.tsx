import React, { useMemo } from 'react';
import { CockpitProvider } from '../components/cockpit/CockpitContext';
import { DockedPilotInspector } from '../components/cockpit/DockedPilotInspector';
import { OnboardingDock } from '../components/cockpit/OnboardingDock';
import { useCockpit, useOptionalCockpit } from '../components/cockpit/useCockpit';
import { StatusGlyph } from '../components/ui/StatusGlyph';
import { type RouteMetadata, useDocumentMetadata } from '../lib/routeMetadata';
import { buildIndustrySkillRows } from '../utils/fleetWorkbench';
import {
  formatCompactSp,
  formatDuration,
  formatLiveCountdown,
  MS_PER_DAY,
} from '../utils/formatters';

export const metadata: RouteMetadata = {
  title: 'Industry & Skills | Clone Bay (Unofficial)',
  description: 'Cross-alt manufacturing, research jobs, idle slot alerts, and fleet skill queues.',
  alternates: { canonical: '/industry' },
};

const QUEUE_HORIZON_DAYS = 14;
const QUEUE_HORIZON_MS = QUEUE_HORIZON_DAYS * MS_PER_DAY;
const PERCENT_MAX = 100;

const IndustrySkillsContent: React.FC = () => {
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

  const board = useMemo(
    () => buildIndustrySkillRows(filteredPilots, characters, configs, nowMs),
    [filteredPilots, characters, configs, nowMs]
  );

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
          <div className="flex items-center justify-between gap-2">
            <h1 className="font-sans text-base font-semibold tracking-tight text-ink-primary">
              Industry &amp; Skills
            </h1>
            <span className="text-[11px] text-accent font-semibold">
              {board.totals.totalSpPerHour.toLocaleString()} SP/hr fleet
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div className="border border-line bg-panel p-2.5 rounded-sm">
              <span className="block text-[11px] uppercase tracking-wider text-ink-muted">Active Jobs</span>
              <span className="block text-base font-semibold text-ink-primary mt-0.5">
                {board.totals.activeJobs}
              </span>
            </div>
            <div className="border border-line bg-panel p-2.5 rounded-sm">
              <span className="block text-[11px] uppercase tracking-wider text-ink-muted">Ready / Due</span>
              <span className="block text-base font-semibold text-status-red mt-0.5">
                {board.totals.readyOrDueJobs}
              </span>
            </div>
            <div className="border border-line bg-panel p-2.5 rounded-sm">
              <span className="block text-[11px] uppercase tracking-wider text-ink-muted">Idle Slot Pilots</span>
              <span className="block text-base font-semibold text-status-yellow mt-0.5">
                {board.totals.idleSlotPilots}
              </span>
            </div>
            <div className="border border-line bg-panel p-2.5 rounded-sm">
              <span className="block text-[11px] uppercase tracking-wider text-ink-muted">Paused Queues</span>
              <span className="block text-base font-semibold text-status-red mt-0.5">
                {board.totals.pausedQueues}
              </span>
            </div>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto cb-scroll p-4 space-y-6 font-mono text-xs tabular-nums">
          {board.idleSlotAlerts.length > 0 && (
            <section aria-label="Idle industry slot alerts" className="space-y-2">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-status-red">
                Idle Industry Slots ({board.idleSlotAlerts.length})
              </h2>
              <ul className="space-y-1.5">
                {board.idleSlotAlerts.map((alert) => (
                  <li key={alert.characterId}>
                    <button
                      type="button"
                      onClick={() => selectPilot(alert.characterId, true)}
                      className="w-full text-left border border-status-red/50 bg-status-red/10 px-3 py-2 rounded-sm flex flex-wrap items-center justify-between gap-2 hover:bg-status-red/15 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      <span className="flex items-center gap-2">
                        <StatusGlyph status="red" size="sm" />
                        <span className="font-sans font-semibold text-ink-primary">{alert.displayName}</span>
                        {alert.roleTag && (
                          <span className="px-1.5 py-0.5 bg-canvas border border-line text-[11px] text-accent rounded-sm">
                            {alert.roleTag}
                          </span>
                        )}
                        <span className="font-sans text-ink-secondary">{alert.message}</span>
                      </span>
                      <span className="text-[11px] uppercase tracking-wider text-status-red font-semibold">
                        Inspect
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-label="Active industry jobs" className="space-y-2">
            <div className="flex items-center justify-between border-b border-line pb-1">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-primary">
                Active Manufacturing &amp; Research Jobs
              </h2>
              <span className="text-[11px] text-ink-muted">{board.jobs.length}</span>
            </div>

            {board.jobs.length === 0 ? (
              <p className="border border-line bg-panel p-4 font-sans text-xs text-ink-secondary">
                No active manufacturing or research jobs tracked.
              </p>
            ) : (
              <ul className="divide-y divide-line border border-line bg-panel">
                {board.jobs.map((job) => {
                  const glyph = job.status === 'Red' ? 'red' : job.status === 'Yellow' ? 'yellow' : 'green';
                  const isSelected = job.characterId === selectedPilotId;
                  const countdown =
                    job.remainingMs <= 0 ? 'READY' : formatLiveCountdown(job.endAt, nowMs);

                  return (
                    <li key={job.id}>
                      <button
                        type="button"
                        onClick={() => selectPilot(job.characterId, true)}
                        aria-current={isSelected ? 'true' : undefined}
                        className={`w-full text-left px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
                          isSelected
                            ? 'bg-accent-tint border-l-2 border-l-accent'
                            : 'hover:bg-elevated border-l-2 border-l-transparent'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <StatusGlyph status={glyph} size="sm" quiet={glyph === 'green'} />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-sans font-semibold text-ink-primary">
                                {job.displayName}
                              </span>
                              <span className="px-1.5 py-0.5 bg-canvas border border-line text-[11px] uppercase text-ink-secondary rounded-sm">
                                {job.activityName}
                              </span>
                            </div>
                            <p className="font-sans text-xs text-ink-secondary truncate">
                              {job.blueprintName} ({job.runs}x)
                              {job.locationName ? ` · ${job.locationName}` : ''}
                            </p>
                          </div>
                        </div>

                        <span
                          className={`shrink-0 ${
                            job.status === 'Red'
                              ? 'text-status-red font-semibold'
                              : job.status === 'Yellow'
                                ? 'text-status-yellow font-semibold'
                                : 'text-ink-secondary'
                          }`}
                        >
                          {countdown}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section aria-label="Fleet skill queues" className="space-y-2">
            <div className="flex items-center justify-between border-b border-line pb-1">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-primary">
                Fleet Skill Queues
              </h2>
              <span className="text-[11px] text-ink-muted">{board.skillQueues.length} pilots</span>
            </div>

            <ul className="divide-y divide-line border border-line bg-panel">
              {board.skillQueues.map((row) => {
                const glyph =
                  row.status === 'Red'
                    ? 'red'
                    : row.status === 'Yellow'
                      ? 'yellow'
                      : row.status === 'Green'
                        ? 'green'
                        : 'offline';
                const isSelected = row.characterId === selectedPilotId;
                const queueRemMs =
                  row.queueFinishAt !== null ? Math.max(0, row.queueFinishAt - nowMs) : 0;
                const fillPct = Math.min(
                  PERCENT_MAX,
                  Math.round((queueRemMs / QUEUE_HORIZON_MS) * PERCENT_MAX)
                );

                return (
                  <li key={row.characterId}>
                    <button
                      type="button"
                      onClick={() => selectPilot(row.characterId, true)}
                      aria-current={isSelected ? 'true' : undefined}
                      className={`w-full text-left px-3 py-2.5 grid grid-cols-1 md:grid-cols-[minmax(160px,1.1fr)_minmax(160px,1.2fr)_minmax(130px,1fr)_auto] items-center gap-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
                        isSelected
                          ? 'bg-accent-tint border-l-2 border-l-accent'
                          : 'hover:bg-elevated border-l-2 border-l-transparent'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <StatusGlyph status={glyph} size="sm" quiet={glyph === 'green'} />
                        <span className="font-sans font-semibold text-ink-primary truncate">
                          {row.displayName}
                        </span>
                        {row.roleTag && (
                          <span className="px-1.5 py-0.5 bg-canvas border border-line text-[11px] text-accent rounded-sm shrink-0">
                            {row.roleTag}
                          </span>
                        )}
                      </div>

                      <div className="min-w-0">
                        <span className={row.status === 'Red' ? 'text-status-red font-semibold' : 'text-ink-primary'}>
                          {row.activeSkill === 'None' ? 'Queue Paused' : row.activeSkill}
                        </span>
                        <span className="text-ink-muted">
                          {' '}
                          · {row.ratePerHour > 0 ? `${row.ratePerHour.toLocaleString()} SP/hr` : '0 SP/hr'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <div className="cb-depletion-track flex-1" aria-hidden="true">
                          <div
                            className={`cb-depletion-fill ${
                              row.status === 'Red'
                                ? 'bg-status-red'
                                : row.status === 'Yellow'
                                  ? 'bg-status-yellow'
                                  : 'bg-accent'
                            }`}
                            style={{ transform: `scaleX(${fillPct / PERCENT_MAX})` }}
                          />
                        </div>
                        <span className="text-[11px] text-ink-secondary w-14 text-right">
                          {queueRemMs > 0 ? formatDuration(queueRemMs) : 'EMPTY'}
                        </span>
                      </div>

                      <div className="text-right text-ink-secondary">
                        {formatCompactSp(row.totalSp)} SP
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </div>

      <DockedPilotInspector />
    </div>
  );
};

export default function IndustrySkillsPage() {
  useDocumentMetadata(metadata);
  const cockpit = useOptionalCockpit();

  if (cockpit?.isInsideCockpit) {
    return <IndustrySkillsContent />;
  }

  return (
    <CockpitProvider>
      <IndustrySkillsContent />
    </CockpitProvider>
  );
}
