import type { CharacterConfig, CharacterStatus, StatusLight } from '../../schemas/storage';
import type { PilotSummary, UrgentAlert } from '../fleetSummary';
import {
  formatCompactIsk,
  MS_PER_DAY,
  MS_PER_HOUR,
  MS_PER_MINUTE,
  PAD_WIDTH,
} from '../formatters';

export type CardMetricTone = 'red' | 'yellow' | 'green' | 'muted';

export interface CardMetricCell {
  readonly label: 'SKILL' | 'PI' | 'INDY' | 'ISK';
  readonly value: string;
  readonly tone: CardMetricTone;
  readonly showDot: boolean;
}

export interface PilotCardSummary {
  readonly subtitle: string;
  readonly metrics: {
    readonly skill: CardMetricCell;
    readonly pi: CardMetricCell;
    readonly indy: CardMetricCell;
    readonly isk: CardMetricCell;
  };
  readonly footer: {
    readonly tone: 'red' | 'yellow' | 'green' | 'offline';
    readonly text: string;
    readonly extraAlertCount: number;
  };
}

const HOURS_SHORT_WINDOW = 4;
const SHORT_WINDOW_MS = HOURS_SHORT_WINDOW * MS_PER_HOUR;
const DAYS_COMPACT_THRESHOLD = 2;
const MINUTES_PER_HOUR = 60;
const SHORT_MESSAGE_MAX_CHARS = 34;

function lightToTone(light: StatusLight): CardMetricTone {
  if (light === 'Red') return 'red';
  if (light === 'Yellow') return 'yellow';
  if (light === 'Green') return 'green';
  return 'muted';
}

function formatCompactCardDuration(remainingMs: number): string {
  if (remainingMs <= 0) return '00:00';
  if (remainingMs < SHORT_WINDOW_MS) {
    const totalMinutes = Math.max(1, Math.floor(remainingMs / MS_PER_MINUTE));
    const hours = Math.floor(totalMinutes / MINUTES_PER_HOUR);
    const minutes = totalMinutes % MINUTES_PER_HOUR;
    return `${hours.toString().padStart(PAD_WIDTH, '0')}:${minutes.toString().padStart(PAD_WIDTH, '0')}`;
  }
  if (remainingMs < MS_PER_DAY) {
    return `${Math.round(remainingMs / MS_PER_HOUR)}h`;
  }
  const days = Math.floor(remainingMs / MS_PER_DAY);
  const hours = Math.floor((remainingMs % MS_PER_DAY) / MS_PER_HOUR);
  if (days >= DAYS_COMPACT_THRESHOLD || hours === 0) {
    return `${days}d`;
  }
  return `${days}d ${hours}h`;
}

function resolveSkillCell(status: CharacterStatus, nowMs: number): CardMetricCell {
  const tone = lightToTone(status.skills);
  if (status.skills === 'Offline') {
    return { label: 'SKILL', value: '--', tone: 'muted', showDot: false };
  }
  const finishAt =
    status.queueFinishAt ??
    status.skillsContext?.queueFinishAt ??
    status.activeSkillFinishAt ??
    status.skillsContext?.activeSkillFinishAt;
  if (finishAt === undefined || !Number.isFinite(finishAt) || finishAt <= nowMs) {
    return { label: 'SKILL', value: 'Empty', tone: 'red', showDot: true };
  }
  return {
    label: 'SKILL',
    value: formatCompactCardDuration(finishAt - nowMs),
    tone,
    showDot: tone === 'red' || tone === 'yellow',
  };
}

function resolvePiCell(status: CharacterStatus, nowMs: number): CardMetricCell {
  const tone = lightToTone(status.pi);
  if (status.pi === 'Offline') {
    return { label: 'PI', value: '--', tone: 'muted', showDot: false };
  }
  const timers = status.piTimers ?? [];
  if (timers.length === 0) {
    return {
      label: 'PI',
      value: status.pi === 'Red' ? 'DUE' : '--',
      tone,
      showDot: tone === 'red' || tone === 'yellow',
    };
  }
  let soonestMs: number | null = null;
  for (const timer of timers) {
    if (timer.expiresAt === null || !Number.isFinite(timer.expiresAt) || timer.expiresAt <= nowMs) {
      return { label: 'PI', value: 'DUE', tone: 'red', showDot: true };
    }
    if (soonestMs === null || timer.expiresAt < soonestMs) {
      soonestMs = timer.expiresAt;
    }
  }
  return {
    label: 'PI',
    value: soonestMs === null ? '--' : formatCompactCardDuration(soonestMs - nowMs),
    tone,
    showDot: tone === 'red' || tone === 'yellow',
  };
}

function resolveIndyCell(status: CharacterStatus, nowMs: number): CardMetricCell {
  const tone = lightToTone(status.industry);
  if (status.industry === 'Offline') {
    return { label: 'INDY', value: '--', tone: 'muted', showDot: false };
  }
  const timers = status.indyTimers ?? [];
  if (timers.length === 0) {
    return {
      label: 'INDY',
      value: 'Idle',
      tone,
      showDot: tone === 'red' || tone === 'yellow',
    };
  }
  let soonestMs: number | null = null;
  for (const job of timers) {
    if (job.jobStatus === 'ready' || !Number.isFinite(job.endAt) || job.endAt <= nowMs) {
      return { label: 'INDY', value: 'READY', tone: 'red', showDot: true };
    }
    if (soonestMs === null || job.endAt < soonestMs) {
      soonestMs = job.endAt;
    }
  }
  return {
    label: 'INDY',
    value: soonestMs === null ? 'Idle' : formatCompactCardDuration(soonestMs - nowMs),
    tone,
    showDot: tone === 'red' || tone === 'yellow',
  };
}

function resolveIskCell(pilot: PilotSummary, status: CharacterStatus): CardMetricCell {
  const tone = lightToTone(pilot.walletStatus);
  const value = typeof status.isk === 'number' ? formatCompactIsk(status.isk) : '--';
  return {
    label: 'ISK',
    value,
    tone,
    showDot: tone === 'red' || tone === 'yellow',
  };
}

function formatShortAlertHeadline(
  alert: UrgentAlert,
  cells: PilotCardSummary['metrics']
): string {
  if (alert.domain === 'AUTH') return 'OAuth session expired';
  if (alert.domain === 'SKILL') {
    return alert.severity === 'red' ? 'Skill queue empty' : `Skill queue ${cells.skill.value}`;
  }
  if (alert.domain === 'PI') {
    if (alert.severity === 'red' || cells.pi.value === 'DUE') return 'PI extractor expired';
    return `PI expires in ${cells.pi.value}`;
  }
  if (alert.domain === 'INDY') {
    if (cells.indy.value === 'READY') return 'Industry job ready';
    if (cells.indy.value === 'Idle') return 'Industry slots idle';
    return `Indy ready in ${cells.indy.value}`;
  }
  if (alert.domain === 'WALLET') return `Wallet low (${cells.isk.value})`;
  if (alert.domain === 'WAR') return 'Active war declaration';
  if (alert.message.length <= SHORT_MESSAGE_MAX_CHARS) return alert.message;
  return `${alert.message.slice(0, SHORT_MESSAGE_MAX_CHARS - 1).trimEnd()}…`;
}

export function buildPilotCardSummary(
  pilot: PilotSummary,
  status: CharacterStatus,
  config: CharacterConfig | undefined,
  nowMs: number
): PilotCardSummary {
  const role = config?.roleTag?.trim();
  const fallbackParts = [status.shipTypeName, status.locationName].filter(
    (part): part is string => Boolean(part && part.trim().length > 0)
  );
  const subtitle = role || fallbackParts.join(' · ') || 'Pilot';

  const metrics: PilotCardSummary['metrics'] = {
    skill: resolveSkillCell(status, nowMs),
    pi: resolvePiCell(status, nowMs),
    indy: resolveIndyCell(status, nowMs),
    isk: resolveIskCell(pilot, status),
  };

  const primaryAlert = pilot.urgentAlerts[0];
  if (primaryAlert) {
    return {
      subtitle,
      metrics,
      footer: {
        tone: primaryAlert.severity,
        text: formatShortAlertHeadline(primaryAlert, metrics),
        extraAlertCount: Math.max(0, pilot.urgentAlerts.length - 1),
      },
    };
  }

  return {
    subtitle,
    metrics,
    footer: {
      tone: pilot.severity === 'offline' ? 'offline' : 'green',
      text: pilot.severity === 'offline' ? 'Telemetry offline' : 'All systems nominal',
      extraAlertCount: 0,
    },
  };
}
