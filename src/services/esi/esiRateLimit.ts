import { logger } from '../../utils/logger';

export const DOWNTIME_HOUR_UTC = 11;
export const DOWNTIME_DURATION_MINUTES = 15;
export const CRITICAL_ERROR_LIMIT = 20;
export const PAUSE_DURATION_SECONDS = 60;
export const MS_PER_SECOND = 1000;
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
    clockDriftOffset = serverTime - localTime;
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
      return parsedReset;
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
    pauseUntil = getAdjustedNow() + durationSeconds * MS_PER_SECOND;
    return;
  }

  if (errorLimitRemainHeader !== null) {
    const remain = parseInt(errorLimitRemainHeader, 10);
    if (!Number.isNaN(remain) && remain < CRITICAL_ERROR_LIMIT) {
      const durationSeconds = resolvePauseDurationSeconds(errorLimitResetHeader);
      logger.error(`ESI error limit critically low: ${remain}. Pausing all requests for ${durationSeconds} seconds.`);
      isGlobalPauseActive = true;
      pauseUntil = getAdjustedNow() + durationSeconds * MS_PER_SECOND;
    }
  }
}

export function isPaused(): boolean {
  if (isGlobalPauseActive && getAdjustedNow() < pauseUntil) {
    return true;
  } else if (isGlobalPauseActive && getAdjustedNow() >= pauseUntil) {
    isGlobalPauseActive = false;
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
