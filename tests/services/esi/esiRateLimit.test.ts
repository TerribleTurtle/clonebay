import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  checkDailyDowntime,
  checkAndApplyRateLimitError,
  isPaused,
  updateClockDrift,
  getAdjustedNow,
  resetGlobalPauseForTests
} from '../../../src/services/esi/esiRateLimit';

describe('esiRateLimit', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetGlobalPauseForTests();
  });

  afterEach(() => {
    vi.useRealTimers();
    resetGlobalPauseForTests();
  });

  it('should adjust time based on clock drift', () => {
    const localNow = new Date('2026-06-13T12:00:00Z').getTime();
    vi.setSystemTime(localNow);

    // Server is 5 minutes ahead
    const serverDateStr = new Date(localNow + 5 * 60 * 1000).toUTCString();
    updateClockDrift(serverDateStr);

    const adjusted = getAdjustedNow();
    expect(adjusted).toBe(localNow + 5 * 60 * 1000);
  });

  it('should identify daily downtime between 11:00 and 11:15 UTC', () => {
    // 11:05 UTC
    vi.setSystemTime(new Date('2026-06-13T11:05:00Z').getTime());
    expect(checkDailyDowntime()).toBe(true);
    
    // 11:15 UTC exactly (downtime over)
    vi.setSystemTime(new Date('2026-06-13T11:15:00Z').getTime());
    expect(checkDailyDowntime()).toBe(false);

    // 10:59 UTC
    vi.setSystemTime(new Date('2026-06-13T10:59:59Z').getTime());
    expect(checkDailyDowntime()).toBe(false);
  });

  it('should pause requests if X-Esi-Error-Limit-Remain drops below 20', () => {
    vi.setSystemTime(new Date('2026-06-13T12:00:00Z').getTime());
    
    checkAndApplyRateLimitError('19');
    expect(isPaused()).toBe(true);

    // After 60 seconds, it should be unpaused
    vi.advanceTimersByTime(60 * 1000);
    expect(isPaused()).toBe(false);
  });

  it('should not pause if limit is >= 20', () => {
    checkAndApplyRateLimitError('20');
    expect(isPaused()).toBe(false);
  });

  it('should handle invalid limit values gracefully', () => {
    checkAndApplyRateLimitError('invalid');
    expect(isPaused()).toBe(false);
    
    checkAndApplyRateLimitError(null);
    expect(isPaused()).toBe(false);
  });

  it('ignores malformed Date headers so clockDriftOffset is never poisoned to NaN', () => {
    const localNow = new Date('2026-06-13T12:00:00Z').getTime();
    vi.setSystemTime(localNow);

    updateClockDrift('not-a-valid-http-date');
    expect(Number.isFinite(getAdjustedNow())).toBe(true);
    expect(getAdjustedNow()).toBe(localNow);
    expect(checkDailyDowntime()).toBe(false);
  });

  it('triggers global pause on HTTP 420 and honors X-Esi-Error-Limit-Reset with 60s fallback', () => {
    vi.setSystemTime(new Date('2026-06-13T12:00:00Z').getTime());

    checkAndApplyRateLimitError(null, '25', 420);
    expect(isPaused()).toBe(true);

    vi.advanceTimersByTime(24 * 1000);
    expect(isPaused()).toBe(true);

    vi.advanceTimersByTime(1000);
    expect(isPaused()).toBe(false);

    // Fallback to 60s when X-Esi-Error-Limit-Reset is missing/invalid
    checkAndApplyRateLimitError(null, 'bad', 420);
    expect(isPaused()).toBe(true);
    vi.advanceTimersByTime(59 * 1000);
    expect(isPaused()).toBe(true);
    vi.advanceTimersByTime(1000);
    expect(isPaused()).toBe(false);
  });

  it('clamps oversized X-Esi-Error-Limit-Reset to 300s, keeps pauses immune to Date drift, and rejects >24h Date drift', () => {
    const localNow = new Date('2026-06-13T12:00:00Z').getTime();
    vi.setSystemTime(localNow);

    // Oversized epoch-like reset header must clamp to 300s max
    checkAndApplyRateLimitError(null, '1770000000', 420);
    expect(isPaused()).toBe(true);
    vi.advanceTimersByTime(299 * 1000);
    expect(isPaused()).toBe(true);

    // Concurrent Date header jumping forward by +10m must NOT prematurely cancel active pause
    updateClockDrift(new Date(Date.now() + 10 * 60 * 1000).toUTCString());
    expect(isPaused()).toBe(true);

    vi.advanceTimersByTime(1000);
    expect(isPaused()).toBe(false);

    // Absurd >24h Date header (e.g. 1970 or far-future downtime window) must be ignored
    const beforeBadDrift = getAdjustedNow();
    updateClockDrift(new Date('1970-01-01T11:05:00Z').toUTCString());
    expect(getAdjustedNow()).toBe(beforeBadDrift);
    expect(checkDailyDowntime()).toBe(false);
  });
});
