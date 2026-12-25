import React from 'react';
import type { CharacterStatus, IndyTimerEntry, PiTimerEntry } from '../../schemas/storage';
import { formatActivityName, formatLiveCountdown } from '../../utils/formatters';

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

const TIMER_BADGE_STYLE = {
  Green: 'border-status-green/50 bg-status-green/10 text-status-green',
  Yellow: 'border-status-yellow/50 bg-status-yellow/10 text-status-yellow',
  Red: 'border-status-red/60 bg-status-red/10 text-status-red',
  Offline: 'border-eve-border bg-eve-void text-zinc-500',
} as const;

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
    activeSkillFinishAt !== undefined
      ? formatLiveCountdown(activeSkillFinishAt, nowMs)
      : null;
  const queueCountdown =
    queueFinishAt !== undefined ? formatLiveCountdown(queueFinishAt, nowMs) : null;

  return (
    <>
      {/* Skill Queue */}
      <section aria-label="Skill queue countdowns" className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
            Skill Queue
          </h2>
          <span
            className={`px-2 py-0.5 text-[10px] border uppercase ${TIMER_BADGE_STYLE[status.skills]}`}
          >
            {status.skills}
          </span>
        </div>
        <div className="border border-eve-border bg-eve-panel p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-sans text-sm text-zinc-100 truncate">
              {status.skillsContext?.activeSkill || 'No active skill'}
            </span>
            <span className="text-status-cyan font-semibold shrink-0">
              {activeSkillCountdown ?? 'Idle'}
            </span>
          </div>
          {queueCountdown && (
            <div className="flex items-center justify-between text-[11px] text-zinc-400 border-t border-eve-border pt-2">
              <span>Total Queue Remaining</span>
              <span className="text-zinc-200">{queueCountdown}</span>
            </div>
          )}
        </div>
      </section>

      {/* Planetary Interaction */}
      <section aria-label="Planetary interaction timers" className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
            Planetary Interaction
          </h2>
          <span
            className={`px-2 py-0.5 text-[10px] border uppercase ${TIMER_BADGE_STYLE[status.pi]}`}
          >
            {status.pi}
          </span>
        </div>
        <div className="border border-eve-border bg-eve-panel divide-y divide-eve-border">
          {piTimers && piTimers.length > 0 ? (
            piTimers.map((entry, index) => {
              const isExpired = entry.expiresAt === null || entry.expiresAt <= nowMs;
              return (
                <div
                  key={`${entry.planetId}-${index}`}
                  className="p-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="font-sans text-xs text-zinc-100 truncate">
                      {entry.systemName} - {entry.planetName}
                    </p>
                    {entry.planetType && (
                      <p className="text-[11px] text-zinc-500 capitalize">{entry.planetType}</p>
                    )}
                  </div>
                  <span
                    className={`shrink-0 px-2 py-0.5 border text-[11px] font-semibold ${TIMER_BADGE_STYLE[entry.status]}`}
                  >
                    {isExpired ? 'Expired' : formatLiveCountdown(entry.expiresAt, nowMs)}
                  </span>
                </div>
              );
            })
          ) : piAlerts && piAlerts.length > 0 ? (
            piAlerts.map((line, index) => (
              <div key={index} className="p-2.5 font-sans text-xs text-zinc-300">
                {line}
              </div>
            ))
          ) : (
            <div className="p-2.5 font-sans text-xs text-zinc-500">
              No active PI extractors detected.
            </div>
          )}
        </div>
      </section>

      {/* Industry Jobs */}
      <section aria-label="Industry job timers" className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
            Industry Jobs
          </h2>
          <span
            className={`px-2 py-0.5 text-[10px] border uppercase ${TIMER_BADGE_STYLE[status.industry]}`}
          >
            {status.industry}
          </span>
        </div>
        <div className="border border-eve-border bg-eve-panel divide-y divide-eve-border">
          {indyTimers && indyTimers.length > 0 ? (
            indyTimers.map((job) => {
              const isReady = job.jobStatus === 'ready' || job.endAt <= nowMs;
              return (
                <div key={job.jobId} className="p-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-sans text-xs text-zinc-100 truncate">
                      {job.blueprintName} <span className="text-zinc-400">x{job.runs}</span>
                    </p>
                    <p className="text-[11px] text-zinc-500 truncate">
                      {formatActivityName(job.activityId)}
                      {job.locationName ? ` · ${job.locationName}` : ''}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 px-2 py-0.5 border text-[11px] font-semibold ${TIMER_BADGE_STYLE[job.status]}`}
                  >
                    {isReady ? 'Ready' : formatLiveCountdown(job.endAt, nowMs)}
                  </span>
                </div>
              );
            })
          ) : indyAlerts && indyAlerts.length > 0 ? (
            indyAlerts.map((line, index) => (
              <div key={index} className="p-2.5 font-sans text-xs text-zinc-300">
                {line}
              </div>
            ))
          ) : (
            <div className="p-2.5 font-sans text-xs text-zinc-500">No active industry jobs.</div>
          )}
        </div>
      </section>
    </>
  );
};
