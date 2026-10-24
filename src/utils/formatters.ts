export const MS_PER_SECOND = 1000;
export const SECONDS_PER_MINUTE = 60;
export const MINUTES_PER_HOUR = 60;
export const HOURS_PER_DAY = 24;
export const PAD_WIDTH = 2;

export const MS_PER_MINUTE = MS_PER_SECOND * SECONDS_PER_MINUTE;
export const MS_PER_HOUR = MS_PER_MINUTE * MINUTES_PER_HOUR;
export const MS_PER_DAY = MS_PER_HOUR * HOURS_PER_DAY;

export function formatDuration(ms: number): string {
  if (ms <= 0) return '0s';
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

export function formatFatigueTimer(expireDateIso: string | undefined, nowMs: number): string {
  if (!expireDateIso) return '00:00:00';
  const expireMs = new Date(expireDateIso).getTime();
  if (Number.isNaN(expireMs) || expireMs <= nowMs) {
    return '00:00:00';
  }

  const remainingMs = expireMs - nowMs;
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
