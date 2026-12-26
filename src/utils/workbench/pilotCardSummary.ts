import type { CharacterConfig, CharacterStatus, StatusLight } from '../../schemas/storage';
import type { PilotSummary, UrgentAlert } from '../fleetSummary';
import {
  formatCompactIsk,
  formatCompactSp,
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

export interface CardSecondaryAlert {
  readonly domain: 'AUTH' | 'WAR' | 'MAIL';
  readonly severity: 'red' | 'yellow';
  readonly label: string;
}

export interface PilotCardSummary {
  readonly subtitle: string | null;
  readonly metrics: {
    readonly skill: CardMetricCell;
    readonly pi: CardMetricCell;
    readonly indy: CardMetricCell;
    readonly isk: CardMetricCell;
  };
  readonly secondaryAlerts: readonly CardSecondaryAlert[];
}

const HOURS_SHORT_WINDOW = 4;
const SHORT_WINDOW_MS = HOURS_SHORT_WINDOW * MS_PER_HOUR;
const DAYS_COMPACT_THRESHOLD = 2;
const MINUTES_PER_HOUR = 60;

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

function extractSecondaryAlerts(alerts: readonly UrgentAlert[]): CardSecondaryAlert[] {
  const secondary: CardSecondaryAlert[] = [];
  for (const alert of alerts) {
    if (alert.domain === 'AUTH') {
      secondary.push({ domain: 'AUTH', severity: alert.severity, label: 'OAuth expired' });
    } else if (alert.domain === 'WAR') {
      secondary.push({ domain: 'WAR', severity: alert.severity, label: 'Active war' });
    } else if (alert.domain === 'MAIL') {
      secondary.push({ domain: 'MAIL', severity: alert.severity, label: 'Unread mail' });
    }
  }
  return secondary;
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
  const spFallback =
    typeof status.totalSp === 'number' && Number.isFinite(status.totalSp) && status.totalSp > 0
      ? `${formatCompactSp(status.totalSp)} SP`
      : null;
  const subtitle = role || (fallbackParts.length > 0 ? fallbackParts.join(' · ') : spFallback);

  const metrics: PilotCardSummary['metrics'] = {
    skill: resolveSkillCell(status, nowMs),
    pi: resolvePiCell(status, nowMs),
    indy: resolveIndyCell(status, nowMs),
    isk: resolveIskCell(pilot, status),
  };

  return {
    subtitle,
    metrics,
    secondaryAlerts: extractSecondaryAlerts(pilot.urgentAlerts),
  };
}
