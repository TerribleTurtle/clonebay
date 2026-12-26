import React, { useMemo } from 'react';
import { CockpitProvider } from '../components/cockpit/CockpitContext';
import { DockedPilotInspector } from '../components/cockpit/DockedPilotInspector';
import { SeverityFilterTabs } from '../components/cockpit/SeverityFilterTabs';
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
    nowMs,
    selectedPilotId,
    selectPilot,
  } = useCockpit();

  const board = useMemo(
    () => buildIndustrySkillRows(filteredPilots, characters, configs, nowMs),
    [filteredPilots, characters, configs, nowMs]
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row lg:overflow-hidden">
      <div className="flex-1 min-w-0 min-h-0 flex flex-col lg:overflow-hidden">
        <div className="shrink-0 px-5 pt-4 pb-2.5 border-b border-line/60 flex flex-wrap items-baseline justify-between gap-3 font-mono text-xs tabular-nums">
          <div className="flex flex-wrap items-baseline gap-5">
            <h1 className="font-sans text-lg font-semibold tracking-tight text-ink-primary">
              Industry &amp; Skills
            </h1>
            <div className="flex flex-wrap items-center gap-4 font-sans text-xs text-ink-secondary">
              <span>
                <strong className="font-mono text-ink-primary font-medium">{board.totals.activeJobs}</strong>{' '}
                active jobs
              </span>
              {board.totals.readyOrDueJobs > 0 && (
                <span>
                  <strong className="font-mono text-status-red font-medium">
                    {board.totals.readyOrDueJobs}
                  </strong>{' '}
                  ready
                </span>
              )}
              {board.totals.idleSlotPilots > 0 && (
                <span>
                  <strong className="font-mono text-status-yellow font-medium">
                    {board.totals.idleSlotPilots}
                  </strong>{' '}
                  idle slot
                </span>
              )}
              {board.totals.pausedQueues > 0 && (
                <span>
                  <strong className="font-mono text-status-red font-medium">
                    {board.totals.pausedQueues}
                  </strong>{' '}
                  paused queue
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <SeverityFilterTabs />
            <span className="text-xs text-ink-secondary">
              <strong className="text-ink-primary font-medium">
                {board.totals.totalSpPerHour.toLocaleString()}
              </strong>{' '}
              SP/hr fleet
            </span>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto cb-scroll px-5 py-4 space-y-6 font-mono text-xs tabular-nums">
          {board.idleSlotAlerts.length > 0 && (
            <section aria-label="Idle industry slot alerts" className="space-y-1">
              <div className="flex items-baseline gap-2 border-b border-line/60 pb-1.5">
                <h2 className="font-sans text-xs font-medium text-status-red">
                  Idle Industry Slots
                </h2>
                <span className="text-[11px] text-status-red">{board.idleSlotAlerts.length}</span>
              </div>
              <ul className="divide-y divide-line/40">
                {board.idleSlotAlerts.map((alert) => (
                  <li key={alert.characterId}>
                    <button
                      type="button"
                      onClick={() => selectPilot(alert.characterId, true)}
                      className="w-full text-left py-2.5 pl-3 pr-2 border-l-2 border-l-status-red hover:bg-panel/45 flex flex-wrap items-baseline justify-between gap-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent"
                    >
                      <span className="flex flex-wrap items-baseline gap-2">
                        <span className="font-sans text-[13px] font-medium text-ink-primary">
                          {alert.displayName}
                        </span>
                        {alert.roleTag && (
                          <span className="font-sans text-[11px] text-ink-muted">{alert.roleTag}</span>
                        )}
                        <span className="font-sans text-xs text-ink-secondary">{alert.message}</span>
                      </span>
                      <span className="text-[11px] text-status-red font-medium">Idle</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-label="Active industry jobs" className="space-y-1">
            <div className="flex items-baseline gap-2 border-b border-line/60 pb-1.5">
              <h2 className="font-sans text-xs font-medium text-ink-secondary">
                Active Manufacturing &amp; Research Jobs
              </h2>
              <span className="text-[11px] text-ink-muted">{board.jobs.length}</span>
            </div>

            {board.jobs.length === 0 ? (
              <p className="py-4 font-sans text-xs text-ink-muted">
                No active manufacturing or research jobs tracked.
              </p>
            ) : (
              <ul className="divide-y divide-line/40">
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
                        className={`w-full text-left py-2.5 pl-3 pr-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 transition-colors duration-150 border-l-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
                          isSelected
                            ? 'bg-panel/80 border-l-accent'
                            : 'hover:bg-panel/45 border-l-transparent'
                        }`}
                      >
                        <div className="flex items-baseline gap-2.5 min-w-0">
                          <StatusGlyph status={glyph} size="sm" quiet={glyph === 'green'} />
                          <span className="font-sans text-[13px] font-medium text-ink-primary shrink-0">
                            {job.displayName}
                          </span>
                          <span className="font-sans text-xs text-ink-secondary truncate">
                            {job.activityName} · {job.blueprintName} ({job.runs}x)
                            {job.locationName ? ` · ${job.locationName}` : ''}
                          </span>
                        </div>

                        <span
                          className={`shrink-0 ${
                            job.status === 'Red'
                              ? 'text-status-red font-medium'
                              : job.status === 'Yellow'
                                ? 'text-status-yellow font-medium'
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

          <section aria-label="Fleet skill queues" className="space-y-1">
            <div className="flex items-baseline gap-2 border-b border-line/60 pb-1.5">
              <h2 className="font-sans text-xs font-medium text-ink-secondary">
                Fleet Skill Queues
              </h2>
              <span className="text-[11px] text-ink-muted">{board.skillQueues.length}</span>
            </div>

            <ul className="divide-y divide-line/40">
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
                      className={`w-full text-left py-2.5 pl-3 pr-2 grid grid-cols-1 md:grid-cols-[minmax(160px,1.1fr)_minmax(160px,1.2fr)_minmax(130px,1fr)_auto] items-center gap-2 transition-colors duration-150 border-l-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent ${
                        isSelected
                          ? 'bg-panel/80 border-l-accent'
                          : 'hover:bg-panel/45 border-l-transparent'
                      }`}
                    >
                      <div className="flex items-baseline gap-2 min-w-0">
                        <StatusGlyph status={glyph} size="sm" quiet={glyph === 'green'} />
                        <span className="font-sans text-[13px] font-medium text-ink-primary truncate">
                          {row.displayName}
                        </span>
                        {row.roleTag && (
                          <span className="font-sans text-[11px] text-ink-muted shrink-0">
                            {row.roleTag}
                          </span>
                        )}
                      </div>

                      <div className="min-w-0 font-sans">
                        <span className={row.status === 'Red' ? 'text-status-red font-medium' : 'text-ink-primary'}>
                          {row.activeSkill === 'None' ? 'Queue Paused' : row.activeSkill}
                        </span>
                        <span className="font-mono text-ink-muted">
                          {' '}
                          · {row.ratePerHour > 0 ? `${row.ratePerHour.toLocaleString()} SP/hr` : '0 SP/hr'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <div className="cb-depletion-track flex-1" aria-hidden="true">
                          <div
                            className={`cb-depletion-fill ${
                              row.status === 'Red'
                                ? 'bg-status-red'
                                : row.status === 'Yellow'
                                  ? 'bg-status-yellow'
                                  : 'bg-accent/80'
                            }`}
                            style={{ transform: `scaleX(${fillPct / PERCENT_MAX})` }}
                          />
                        </div>
                        <span className="text-[11px] text-ink-secondary w-16 text-right">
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
