export const MS_PER_SECOND = 1000;
export const SECONDS_PER_MINUTE = 60;
export const MINUTES_PER_HOUR = 60;
export const HOURS_PER_DAY = 24;
export const PAD_WIDTH = 2;

export const MS_PER_MINUTE = MS_PER_SECOND * SECONDS_PER_MINUTE;
export const MS_PER_HOUR = MS_PER_MINUTE * MINUTES_PER_HOUR;
export const MS_PER_DAY = MS_PER_HOUR * HOURS_PER_DAY;

const ISK_TRILLION = 1_000_000_000_000;
const ISK_BILLION = 1_000_000_000;
const ISK_MILLION = 1_000_000;
const ISK_THOUSAND = 1_000;
const COMPACT_DECIMALS = 2;
const COMPACT_MILLION_DECIMALS = 1;
const JUST_NOW_SECONDS = 5;
const ZERO_ROUNDING_EPSILON = 0.5;

const INDUSTRY_ACTIVITY_NAMES: Readonly<Record<number, string>> = {
  1: 'Manufacturing',
  3: 'TE Research',
  4: 'ME Research',
  5: 'Copying',
  7: 'Reverse Eng.',
  8: 'Invention',
  9: 'Reactions',
  11: 'Reactions',
};

export function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '0s';
  const minutes = Math.floor((ms / MS_PER_MINUTE) % SECONDS_PER_MINUTE);
  const hours = Math.floor((ms / MS_PER_HOUR) % HOURS_PER_DAY);
  const days = Math.floor(ms / MS_PER_DAY);

  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);
  if (parts.length === 0) return '< 1m';
  return parts.join(' ');
}

export function formatLiveCountdown(targetMs: number | null | undefined, nowMs: number): string {
  if (
    targetMs === null ||
    targetMs === undefined ||
    !Number.isFinite(targetMs) ||
    !Number.isFinite(nowMs)
  ) {
    return '--:--:--';
  }
  const remainingMs = targetMs - nowMs;
  if (remainingMs <= 0) {
    return '00:00:00';
  }
  if (remainingMs >= MS_PER_DAY) {
    return formatDuration(remainingMs);
  }
  const totalSeconds = Math.floor(remainingMs / MS_PER_SECOND);
  const seconds = totalSeconds % SECONDS_PER_MINUTE;
  const totalMinutes = Math.floor(totalSeconds / SECONDS_PER_MINUTE);
  const minutes = totalMinutes % MINUTES_PER_HOUR;
  const hours = Math.floor(totalMinutes / MINUTES_PER_HOUR);

  const pad = (n: number) => n.toString().padStart(PAD_WIDTH, '0');
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

export function formatFatigueTimer(expireDateIso: string | undefined, nowMs: number): string {
  if (!expireDateIso || !Number.isFinite(nowMs)) return '00:00:00';
  const expireMs = new Date(expireDateIso).getTime();
  if (!Number.isFinite(expireMs) || expireMs <= nowMs) {
    return '00:00:00';
  }
  return formatLiveCountdown(expireMs, nowMs);
}

function formatCompactMagnitude(abs: number, sign: string): string {
  if (abs >= ISK_TRILLION || Number((abs / ISK_BILLION).toFixed(COMPACT_DECIMALS)) >= ISK_THOUSAND) {
    return `${sign}${(abs / ISK_TRILLION).toFixed(COMPACT_DECIMALS)}T`;
  }
  if (
    abs >= ISK_BILLION ||
    Number((abs / ISK_MILLION).toFixed(COMPACT_MILLION_DECIMALS)) >= ISK_THOUSAND
  ) {
    return `${sign}${(abs / ISK_BILLION).toFixed(COMPACT_DECIMALS)}B`;
  }
  if (abs >= ISK_MILLION || Math.round(abs / ISK_THOUSAND) >= ISK_THOUSAND) {
    return `${sign}${(abs / ISK_MILLION).toFixed(COMPACT_MILLION_DECIMALS)}M`;
  }
  if (abs >= ISK_THOUSAND || Math.round(abs) >= ISK_THOUSAND) {
    return `${sign}${Math.round(abs / ISK_THOUSAND)}K`;
  }
  return `${sign}${Math.round(abs).toLocaleString()}`;
}

export function formatCompactIsk(isk: number): string {
  if (!Number.isFinite(isk)) return '0';
  const abs = Math.abs(isk);
  if (Object.is(isk, -0) || abs < ZERO_ROUNDING_EPSILON) return '0';
  const sign = isk < 0 ? '-' : '';
  return formatCompactMagnitude(abs, sign);
}

export function formatRelativeTime(timestampMs: number | null, nowMs: number): string {
  if (timestampMs === null || !Number.isFinite(timestampMs) || !Number.isFinite(nowMs)) {
    return 'Pending';
  }
  const elapsedSeconds = Math.max(0, Math.floor((nowMs - timestampMs) / MS_PER_SECOND));
  if (elapsedSeconds < JUST_NOW_SECONDS) return 'Just now';
  if (elapsedSeconds < SECONDS_PER_MINUTE) return `${elapsedSeconds}s ago`;
  const elapsedMinutes = Math.floor(elapsedSeconds / SECONDS_PER_MINUTE);
  if (elapsedMinutes < MINUTES_PER_HOUR) return `${elapsedMinutes}m ago`;
  const elapsedHours = Math.floor(elapsedMinutes / MINUTES_PER_HOUR);
  return `${elapsedHours}h ago`;
}

export function formatCompactSp(sp: number): string {
  if (!Number.isFinite(sp) || sp <= 0) return '0';
  if (sp >= ISK_BILLION || Number((sp / ISK_MILLION).toFixed(COMPACT_MILLION_DECIMALS)) >= ISK_THOUSAND) {
    return `${(sp / ISK_BILLION).toFixed(COMPACT_DECIMALS)}B`;
  }
  if (sp >= ISK_MILLION || Math.round(sp / ISK_THOUSAND) >= ISK_THOUSAND) {
    return `${(sp / ISK_MILLION).toFixed(COMPACT_MILLION_DECIMALS)}M`;
  }
  if (sp >= ISK_THOUSAND || Math.round(sp) >= ISK_THOUSAND) {
    return `${Math.round(sp / ISK_THOUSAND)}K`;
  }
  return Math.round(sp).toLocaleString();
}

export function formatActivityName(activityId: number): string {
  return INDUSTRY_ACTIVITY_NAMES[activityId] ?? `Activity ${activityId}`;
}
