import { logger } from '../../utils/logger';

export const DOWNTIME_HOUR_UTC = 11;
export const DOWNTIME_DURATION_MINUTES = 15;
export const CRITICAL_ERROR_LIMIT = 20;
export const PAUSE_DURATION_SECONDS = 60;
export const MAX_PAUSE_DURATION_SECONDS = 300;
export const MS_PER_SECOND = 1000;
const HOURS_PER_DAY = 24;
const MINUTES_PER_HOUR = 60;
const SECONDS_PER_MINUTE = 60;
export const MAX_CLOCK_DRIFT_MS = HOURS_PER_DAY * MINUTES_PER_HOUR * SECONDS_PER_MINUTE * MS_PER_SECOND;
export const HTTP_STATUS_ERROR_LIMITED = 420;

let isGlobalPauseActive = false;
let pauseUntil = 0;
let clockDriftOffset = 0;

export function getAdjustedNow(): number {
  return Date.now() + clockDriftOffset;
}

export function updateClockDrift(serverDateHeader: string | null): void {
  if (serverDateHeader) {
    const serverTime = new Date(serverDateHeader).getTime();
    if (!Number.isFinite(serverTime)) {
      return;
    }
    const localTime = Date.now();
    const nextDrift = serverTime - localTime;
    if (Math.abs(nextDrift) > MAX_CLOCK_DRIFT_MS) {
      return;
    }
    clockDriftOffset = nextDrift;
  }
}

export function checkDailyDowntime(): boolean {
  const nowMs = getAdjustedNow();
  const now = new Date(nowMs);
  const hours = now.getUTCHours();
  const minutes = now.getUTCMinutes();

  if (hours === DOWNTIME_HOUR_UTC && minutes >= 0 && minutes < DOWNTIME_DURATION_MINUTES) {
    return true;
  }
  return false;
}

function resolvePauseDurationSeconds(errorLimitResetHeader: string | null): number {
  if (errorLimitResetHeader !== null) {
    const parsedReset = parseInt(errorLimitResetHeader, 10);
    if (Number.isFinite(parsedReset) && parsedReset > 0) {
      return Math.min(parsedReset, MAX_PAUSE_DURATION_SECONDS);
    }
  }
  return PAUSE_DURATION_SECONDS;
}

export function checkAndApplyRateLimitError(
  errorLimitRemainHeader: string | null,
  errorLimitResetHeader: string | null = null,
  status?: number
): void {
  if (status === HTTP_STATUS_ERROR_LIMITED) {
    const durationSeconds = resolvePauseDurationSeconds(errorLimitResetHeader);
    logger.error(`ESI returned HTTP 420 error limit exceeded. Pausing all requests for ${durationSeconds} seconds.`);
    isGlobalPauseActive = true;
    pauseUntil = Math.max(pauseUntil, Date.now() + durationSeconds * MS_PER_SECOND);
    return;
  }

  if (errorLimitRemainHeader !== null) {
    const remain = parseInt(errorLimitRemainHeader, 10);
    if (!Number.isNaN(remain) && remain < CRITICAL_ERROR_LIMIT) {
      const durationSeconds = resolvePauseDurationSeconds(errorLimitResetHeader);
      logger.error(`ESI error limit critically low: ${remain}. Pausing all requests for ${durationSeconds} seconds.`);
      isGlobalPauseActive = true;
      pauseUntil = Math.max(pauseUntil, Date.now() + durationSeconds * MS_PER_SECOND);
    }
  }
}

export function isPaused(): boolean {
  const localNow = Date.now();
  if (isGlobalPauseActive && localNow < pauseUntil) {
    return true;
  } else if (isGlobalPauseActive && localNow >= pauseUntil) {
    isGlobalPauseActive = false;
    pauseUntil = 0;
  }
  return false;
}

export async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function resetGlobalPauseForTests(): void {
  isGlobalPauseActive = false;
  pauseUntil = 0;
  clockDriftOffset = 0;
}
