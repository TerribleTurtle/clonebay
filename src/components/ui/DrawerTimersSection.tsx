import React from 'react';
import type { CharacterStatus, IndyTimerEntry, PiTimerEntry, StatusLight } from '../../schemas/storage';
import { formatActivityName, formatLiveCountdown } from '../../utils/formatters';
import { StatusGlyph, type StatusGlyphLevel } from './StatusGlyph';

export interface DrawerTimersSectionProps {
  status: CharacterStatus;
  activeSkillFinishAt: number | undefined;
  queueFinishAt: number | undefined;
  piTimers: readonly PiTimerEntry[] | undefined;
  indyTimers: readonly IndyTimerEntry[] | undefined;
  piAlerts: readonly string[] | undefined;
  indyAlerts: readonly string[] | undefined;
  nowMs: number;
}

const TIMER_BADGE_STYLE: Readonly<Record<StatusLight, string>> = {
  Green: 'border-status-green/50 bg-status-green/10 text-status-green',
  Yellow: 'border-status-yellow/60 bg-status-yellow/10 text-status-yellow',
  Red: 'border-status-red/60 bg-status-red/10 text-status-red',
  Offline: 'border-line bg-canvas text-ink-muted',
};

function toGlyph(light: StatusLight): StatusGlyphLevel {
  if (light === 'Red') return 'red';
  if (light === 'Yellow') return 'yellow';
  if (light === 'Green') return 'green';
  return 'offline';
}

export const DrawerTimersSection: React.FC<DrawerTimersSectionProps> = ({
  status,
  activeSkillFinishAt,
  queueFinishAt,
  piTimers,
  indyTimers,
  piAlerts,
  indyAlerts,
  nowMs,
}) => {
  const activeSkillCountdown =
    activeSkillFinishAt !== undefined ? formatLiveCountdown(activeSkillFinishAt, nowMs) : null;
  const queueCountdown =
    queueFinishAt !== undefined ? formatLiveCountdown(queueFinishAt, nowMs) : null;

  return (
    <div className="space-y-4">
      <section aria-label="Skill queue countdowns" className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
            Skill Queue
          </h3>
          <span
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[10px] border rounded-sm uppercase ${TIMER_BADGE_STYLE[status.skills]}`}
          >
            <StatusGlyph status={toGlyph(status.skills)} size="sm" />
            <span>{status.skills}</span>
          </span>
        </div>
        <div className="border border-line bg-panel p-3 space-y-2 rounded-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="font-sans text-sm text-ink-primary truncate">
              {status.skillsContext?.activeSkill || 'No active skill'}
            </span>
            <span className="text-accent font-semibold shrink-0 tabular-nums">
              {activeSkillCountdown ?? 'Idle'}
            </span>
          </div>
          {queueCountdown && (
            <div className="flex items-center justify-between text-[11px] text-ink-secondary border-t border-line pt-2 tabular-nums">
              <span>Total Queue Remaining</span>
              <span className="text-ink-primary">{queueCountdown}</span>
            </div>
          )}
        </div>
      </section>

      <section aria-label="Planetary interaction timers" className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
            Planetary Interaction
          </h3>
          <span
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[10px] border rounded-sm uppercase ${TIMER_BADGE_STYLE[status.pi]}`}
          >
            <StatusGlyph status={toGlyph(status.pi)} size="sm" />
            <span>{status.pi}</span>
          </span>
        </div>
        <div className="border border-line bg-panel divide-y divide-line rounded-sm">
          {piTimers && piTimers.length > 0 ? (
            piTimers.map((entry, index) => {
              const isExpired = entry.expiresAt === null || entry.expiresAt <= nowMs;
              return (
                <div
                  key={`${entry.planetId}-${index}`}
                  className="p-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="font-sans text-xs text-ink-primary truncate">
                      {entry.systemName} - {entry.planetName}
                    </p>
                    {entry.planetType && (
                      <p className="text-[11px] text-ink-muted capitalize">{entry.planetType}</p>
                    )}
                  </div>
                  <span
                    className={`shrink-0 px-2 py-0.5 border rounded-sm text-[11px] font-semibold tabular-nums ${TIMER_BADGE_STYLE[entry.status]}`}
                  >
                    {isExpired ? 'Expired' : formatLiveCountdown(entry.expiresAt, nowMs)}
                  </span>
                </div>
              );
            })
          ) : piAlerts && piAlerts.length > 0 ? (
            piAlerts.map((line, index) => (
              <div key={index} className="p-2.5 font-sans text-xs text-ink-secondary">
                {line}
              </div>
            ))
          ) : (
            <div className="p-2.5 font-sans text-xs text-ink-muted">
              No active PI extractors detected.
            </div>
          )}
        </div>
      </section>

      <section aria-label="Industry job timers" className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
            Industry Jobs
          </h3>
          <span
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[10px] border rounded-sm uppercase ${TIMER_BADGE_STYLE[status.industry]}`}
          >
            <StatusGlyph status={toGlyph(status.industry)} size="sm" />
            <span>{status.industry}</span>
          </span>
        </div>
        <div className="border border-line bg-panel divide-y divide-line rounded-sm">
          {indyTimers && indyTimers.length > 0 ? (
            indyTimers.map((job) => {
              const isReady = job.jobStatus === 'ready' || job.endAt <= nowMs;
              return (
                <div key={job.jobId} className="p-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-sans text-xs text-ink-primary truncate">
                      {job.blueprintName} <span className="text-ink-secondary">x{job.runs}</span>
                    </p>
                    <p className="text-[11px] text-ink-muted truncate">
                      {formatActivityName(job.activityId)}
                      {job.locationName ? ` · ${job.locationName}` : ''}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 px-2 py-0.5 border rounded-sm text-[11px] font-semibold tabular-nums ${TIMER_BADGE_STYLE[job.status]}`}
                  >
                    {isReady ? 'Ready' : formatLiveCountdown(job.endAt, nowMs)}
                  </span>
                </div>
              );
            })
          ) : indyAlerts && indyAlerts.length > 0 ? (
            indyAlerts.map((line, index) => (
              <div key={index} className="p-2.5 font-sans text-xs text-ink-secondary">
                {line}
              </div>
            ))
          ) : (
            <div className="p-2.5 font-sans text-xs text-ink-muted">No active industry jobs.</div>
          )}
        </div>
      </section>
    </div>
  );
};
