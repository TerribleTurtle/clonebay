import React from 'react';
import type { CharacterStatus, IndyTimerEntry, PiTimerEntry, StatusLight } from '../../schemas/storage';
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

const STATUS_TEXT_TONE: Readonly<Record<StatusLight, string>> = {
  Green: 'text-status-green',
  Yellow: 'text-status-yellow',
  Red: 'text-status-red',
  Offline: 'text-ink-muted',
};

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
      <section aria-label="Skill queue countdowns" className="pt-3 border-t border-line/50 space-y-2">
        <div className="flex items-baseline justify-between">
          <h3 className="font-sans text-xs font-medium text-ink-secondary">Skill Queue</h3>
          <span className={`text-[11px] font-medium ${STATUS_TEXT_TONE[status.skills]}`}>
            {status.skills}
          </span>
        </div>
        <div className="space-y-1">
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-sans text-xs text-ink-primary truncate">
              {status.skillsContext?.activeSkill || 'No active skill'}
            </span>
            <span className="text-ink-secondary shrink-0 tabular-nums">
              {activeSkillCountdown ?? 'Idle'}
            </span>
          </div>
          {queueCountdown && (
            <div className="flex items-baseline justify-between text-xs text-ink-muted tabular-nums">
              <span className="font-sans">Total queue</span>
              <span>{queueCountdown}</span>
            </div>
          )}
        </div>
      </section>

      <section aria-label="Planetary interaction timers" className="pt-3 border-t border-line/50 space-y-2">
        <div className="flex items-baseline justify-between">
          <h3 className="font-sans text-xs font-medium text-ink-secondary">Planetary Interaction</h3>
          <span className={`text-[11px] font-medium ${STATUS_TEXT_TONE[status.pi]}`}>
            {status.pi}
          </span>
        </div>
        <div className="space-y-2">
          {piTimers && piTimers.length > 0 ? (
            piTimers.map((entry, index) => {
              const isExpired = entry.expiresAt === null || entry.expiresAt <= nowMs;
              return (
                <div
                  key={`${entry.planetId}-${index}`}
                  className="flex items-baseline justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="font-sans text-xs text-ink-primary truncate">
                      {entry.planetName}{' '}
                      <span className="text-ink-muted">· {entry.systemName}</span>
                    </p>
                  </div>
                  <span
                    className={`shrink-0 text-xs tabular-nums ${
                      isExpired ? 'text-status-red font-medium' : STATUS_TEXT_TONE[entry.status]
                    }`}
                  >
                    {isExpired ? 'Expired' : formatLiveCountdown(entry.expiresAt, nowMs)}
                  </span>
                </div>
              );
            })
          ) : piAlerts && piAlerts.length > 0 ? (
            piAlerts.map((line, index) => (
              <p key={index} className="font-sans text-xs text-ink-secondary">
                {line}
              </p>
            ))
          ) : (
            <p className="font-sans text-xs text-ink-muted">No active PI extractors.</p>
          )}
        </div>
      </section>

      <section aria-label="Industry job timers" className="pt-3 border-t border-line/50 space-y-2">
        <div className="flex items-baseline justify-between">
          <h3 className="font-sans text-xs font-medium text-ink-secondary">Industry Jobs</h3>
          <span className={`text-[11px] font-medium ${STATUS_TEXT_TONE[status.industry]}`}>
            {status.industry}
          </span>
        </div>
        <div className="space-y-2">
          {indyTimers && indyTimers.length > 0 ? (
            indyTimers.map((job) => {
              const isReady = job.jobStatus === 'ready' || job.endAt <= nowMs;
              return (
                <div key={job.jobId} className="flex items-baseline justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-sans text-xs text-ink-primary truncate">
                      {job.blueprintName} <span className="text-ink-muted">×{job.runs}</span>
                    </p>
                    <p className="font-sans text-xs text-ink-muted truncate">
                      {formatActivityName(job.activityId)}
                      {job.locationName ? ` · ${job.locationName}` : ''}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 text-xs tabular-nums ${
                      isReady ? 'text-status-red font-medium' : STATUS_TEXT_TONE[job.status]
                    }`}
                  >
                    {isReady ? 'Ready' : formatLiveCountdown(job.endAt, nowMs)}
                  </span>
                </div>
              );
            })
          ) : indyAlerts && indyAlerts.length > 0 ? (
            indyAlerts.map((line, index) => (
              <p key={index} className="font-sans text-xs text-ink-secondary">
                {line}
              </p>
            ))
          ) : (
            <p className="font-sans text-xs text-ink-muted">No active industry jobs.</p>
          )}
        </div>
      </section>
    </div>
  );
};
