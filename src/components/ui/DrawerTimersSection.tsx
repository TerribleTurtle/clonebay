import React from 'react';
import type { CharacterStatus, IndyTimerEntry, PiTimerEntry, StatusLight } from '../../schemas/storage';
import {
  formatActivityName,
  formatLiveCountdown,
  MS_PER_DAY,
  MS_PER_HOUR,
} from '../../utils/formatters';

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

const SKILL_BAR_HORIZON_DAYS = 14;
const SKILL_BAR_HORIZON_MS = SKILL_BAR_HORIZON_DAYS * MS_PER_DAY;
const PI_BAR_HORIZON_HOURS = 24;
const PI_BAR_HORIZON_MS = PI_BAR_HORIZON_HOURS * MS_PER_HOUR;
const INDY_BAR_HORIZON_HOURS = 24;
const INDY_BAR_HORIZON_MS = INDY_BAR_HORIZON_HOURS * MS_PER_HOUR;

const STATUS_TEXT_TONE: Readonly<Record<StatusLight, string>> = {
  Green: 'text-ink-secondary',
  Yellow: 'text-status-yellow font-medium',
  Red: 'text-status-red font-medium',
  Offline: 'text-ink-muted',
};

function clampRatio(remainingMs: number, horizonMs: number): number {
  if (remainingMs <= 0 || horizonMs <= 0) return 0;
  return Math.min(1, remainingMs / horizonMs);
}

function resolveBarColor(light: StatusLight, fallback: string): string {
  if (light === 'Red') return 'bg-status-red';
  if (light === 'Yellow') return 'bg-status-yellow';
  if (light === 'Offline') return 'bg-ink-muted/40';
  return fallback;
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
  const skillHorizonTarget = queueFinishAt ?? activeSkillFinishAt;
  const skillRemainingMs =
    skillHorizonTarget !== undefined && Number.isFinite(skillHorizonTarget)
      ? Math.max(0, skillHorizonTarget - nowMs)
      : 0;
  const skillRatio = clampRatio(skillRemainingMs, SKILL_BAR_HORIZON_MS);
  const queueCountdown =
    queueFinishAt !== undefined && queueFinishAt > nowMs
      ? formatLiveCountdown(queueFinishAt, nowMs)
      : null;
  const skillCountdown =
    activeSkillFinishAt !== undefined && activeSkillFinishAt > nowMs
      ? formatLiveCountdown(activeSkillFinishAt, nowMs)
      : (queueCountdown ?? 'Idle');

  return (
    <section aria-label="Live timers" className="space-y-4">
      <h3 className="font-sans text-xs font-medium text-ink-secondary">Live Timers</h3>

      <div className="space-y-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-sans text-xs text-ink-primary truncate">
            Skill Queue
            {status.skillsContext?.activeSkill && status.skillsContext.activeSkill !== 'None'
              ? ` · ${status.skillsContext.activeSkill}`
              : ''}
          </span>
          <span className={`shrink-0 text-xs tabular-nums ${STATUS_TEXT_TONE[status.skills]}`}>
            {skillCountdown}
          </span>
        </div>
        <div className="cb-depletion-track" aria-hidden="true">
          <div
            className={`cb-depletion-fill ${resolveBarColor(status.skills, 'bg-status-green')}`}
            style={{ transform: `scaleX(${skillRatio})` }}
          />
        </div>
        {queueCountdown && (
          <p className="font-sans text-[11px] text-ink-muted">Total queue: {queueCountdown}</p>
        )}
      </div>

      {piTimers && piTimers.length > 0 ? (
        piTimers.map((entry, index) => {
          const isExpired = entry.expiresAt === null || entry.expiresAt <= nowMs;
          const remainingMs = isExpired || entry.expiresAt === null ? 0 : entry.expiresAt - nowMs;
          const ratio = clampRatio(remainingMs, PI_BAR_HORIZON_MS);
          return (
            <div key={`${entry.planetId}-${index}`} className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-sans text-xs text-ink-primary truncate">
                  Planetary Interaction · {entry.planetName}
                </span>
                <span
                  className={`shrink-0 text-xs tabular-nums ${
                    isExpired ? 'text-status-red font-medium' : STATUS_TEXT_TONE[entry.status]
                  }`}
                >
                  {isExpired ? 'Expired' : formatLiveCountdown(entry.expiresAt, nowMs)}
                </span>
              </div>
              <div className="cb-depletion-track" aria-hidden="true">
                <div
                  className={`cb-depletion-fill ${resolveBarColor(entry.status, 'bg-status-green')}`}
                  style={{ transform: `scaleX(${ratio})` }}
                />
              </div>
            </div>
          );
        })
      ) : piAlerts && piAlerts.length > 0 ? (
        <div className="space-y-1">
          {piAlerts.map((line, index) => (
            <p key={index} className="font-sans text-xs text-ink-secondary">
              {line}
            </p>
          ))}
        </div>
      ) : (
        <div className="flex items-baseline justify-between gap-2 text-xs text-ink-muted">
          <span className="font-sans">Planetary Interaction</span>
          <span>None</span>
        </div>
      )}

      {indyTimers && indyTimers.length > 0 ? (
        indyTimers.map((job) => {
          const isReady = job.jobStatus === 'ready' || job.endAt <= nowMs;
          const remainingMs = isReady ? 0 : job.endAt - nowMs;
          const ratio = clampRatio(remainingMs, INDY_BAR_HORIZON_MS);
          return (
            <div key={job.jobId} className="space-y-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-sans text-xs text-ink-primary truncate">
                  {formatActivityName(job.activityId)} · {job.blueprintName} ×{job.runs}
                </span>
                <span
                  className={`shrink-0 text-xs tabular-nums ${
                    isReady ? 'text-status-red font-medium' : STATUS_TEXT_TONE[job.status]
                  }`}
                >
                  {isReady ? 'Ready' : formatLiveCountdown(job.endAt, nowMs)}
                </span>
              </div>
              <div className="cb-depletion-track" aria-hidden="true">
                <div
                  className={`cb-depletion-fill ${resolveBarColor(job.status, 'bg-accent')}`}
                  style={{ transform: `scaleX(${ratio})` }}
                />
              </div>
            </div>
          );
        })
      ) : indyAlerts && indyAlerts.length > 0 ? (
        <div className="space-y-1">
          {indyAlerts.map((line, index) => (
            <p key={index} className="font-sans text-xs text-ink-secondary">
              {line}
            </p>
          ))}
        </div>
      ) : (
        <div className="flex items-baseline justify-between gap-2 text-xs text-ink-muted">
          <span className="font-sans">Industry Jobs</span>
          <span>Idle</span>
        </div>
      )}
    </section>
  );
};
