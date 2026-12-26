import { describe, it, expect } from 'vitest';
import {
  formatActivityName,
  formatCompactIsk,
  formatCompactSp,
  formatDuration,
  formatFatigueTimer,
  formatLiveCountdown,
  formatRelativeTime,
} from '../../src/utils/formatters';

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const HOURS_PER_DAY = 24;

const MS_PER_MINUTE = MS_PER_SECOND * SECONDS_PER_MINUTE;
const MS_PER_HOUR = MS_PER_MINUTE * MINUTES_PER_HOUR;
const MS_PER_DAY = MS_PER_HOUR * HOURS_PER_DAY;

describe('formatDuration', () => {
  it('returns "0s" for non-positive and non-finite values', () => {
    expect(formatDuration(0)).toBe('0s');
    expect(formatDuration(-1)).toBe('0s');
    expect(formatDuration(-10000)).toBe('0s');
    expect(formatDuration(Number.NaN)).toBe('0s');
    expect(formatDuration(Number.POSITIVE_INFINITY)).toBe('0s');
  });

  it('returns "< 1m" for positive duration strictly less than 1 minute', () => {
    expect(formatDuration(1)).toBe('< 1m');
    expect(formatDuration(30 * MS_PER_SECOND)).toBe('< 1m');
    expect(formatDuration(59 * MS_PER_SECOND + 999)).toBe('< 1m');
  });

  it('formats minutes only when < 1 hour', () => {
    expect(formatDuration(MS_PER_MINUTE)).toBe('1m');
    expect(formatDuration(15 * MS_PER_MINUTE)).toBe('15m');
    expect(formatDuration(59 * MS_PER_MINUTE + 59 * MS_PER_SECOND)).toBe('59m');
  });

  it('formats hours and minutes when < 1 day', () => {
    expect(formatDuration(MS_PER_HOUR)).toBe('1h');
    expect(formatDuration(MS_PER_HOUR + 30 * MS_PER_MINUTE)).toBe('1h 30m');
    expect(formatDuration(23 * MS_PER_HOUR)).toBe('23h');
  });

  it('formats days, hours, and minutes omitting zero components', () => {
    expect(formatDuration(MS_PER_DAY)).toBe('1d');
    expect(formatDuration(MS_PER_DAY + 2 * MS_PER_HOUR + 3 * MS_PER_MINUTE)).toBe('1d 2h 3m');
    expect(formatDuration(2 * MS_PER_DAY + 5 * MS_PER_MINUTE)).toBe('2d 5m');
    expect(formatDuration(3 * MS_PER_DAY + 4 * MS_PER_HOUR)).toBe('3d 4h');
  });
});

describe('formatFatigueTimer', () => {
  const BASE_NOW = 1700000000000;

  it('returns "00:00:00" when expireDateIso is undefined', () => {
    expect(formatFatigueTimer(undefined, BASE_NOW)).toBe('00:00:00');
  });

  it('returns "00:00:00" when expireDateIso is an invalid date string', () => {
    expect(formatFatigueTimer('invalid-iso-date', BASE_NOW)).toBe('00:00:00');
  });

  it('returns "00:00:00" at the Exact Zero Boundary (expireMs === nowMs)', () => {
    const expireIso = new Date(BASE_NOW).toISOString();
    expect(formatFatigueTimer(expireIso, BASE_NOW)).toBe('00:00:00');
  });

  it('returns "00:00:00" when expire date is in the past (expireMs < nowMs)', () => {
    const expireIso = new Date(BASE_NOW - 5000).toISOString();
    expect(formatFatigueTimer(expireIso, BASE_NOW)).toBe('00:00:00');
  });

  it('returns zero-padded "HH:MM:SS" when remaining duration is > 0 and < 24 hours', () => {
    // 5 hours exactly
    const expire5h = new Date(BASE_NOW + 5 * MS_PER_HOUR).toISOString();
    expect(formatFatigueTimer(expire5h, BASE_NOW)).toBe('05:00:00');

    // 1 minute and 30 seconds
    const expire1m30s = new Date(BASE_NOW + MS_PER_MINUTE + 30 * MS_PER_SECOND).toISOString();
    expect(formatFatigueTimer(expire1m30s, BASE_NOW)).toBe('00:01:30');

    // 23 hours, 59 minutes, 59 seconds
    const expire23h = new Date(BASE_NOW + 23 * MS_PER_HOUR + 59 * MS_PER_MINUTE + 59 * MS_PER_SECOND).toISOString();
    expect(formatFatigueTimer(expire23h, BASE_NOW)).toBe('23:59:59');
  });

  it('returns formatDuration output when remaining duration is >= 24 hours (MS_PER_DAY)', () => {
    const expire1d2h = new Date(BASE_NOW + MS_PER_DAY + 2 * MS_PER_HOUR).toISOString();
    expect(formatFatigueTimer(expire1d2h, BASE_NOW)).toBe('1d 2h');

    const expireExactly1d = new Date(BASE_NOW + MS_PER_DAY).toISOString();
    expect(formatFatigueTimer(expireExactly1d, BASE_NOW)).toBe('1d');
  });
});

describe('formatLiveCountdown', () => {
  const BASE_NOW = 1700000000000;

  it('returns "--:--:--" for missing or non-finite timestamps', () => {
    expect(formatLiveCountdown(null, BASE_NOW)).toBe('--:--:--');
    expect(formatLiveCountdown(undefined, BASE_NOW)).toBe('--:--:--');
    expect(formatLiveCountdown(Number.NaN, BASE_NOW)).toBe('--:--:--');
  });

  it('returns "00:00:00" at the exact zero boundary and for past timestamps', () => {
    expect(formatLiveCountdown(BASE_NOW, BASE_NOW)).toBe('00:00:00');
    expect(formatLiveCountdown(BASE_NOW - 1000, BASE_NOW)).toBe('00:00:00');
  });

  it('formats HH:MM:SS below 24h and compact duration at or above 24h', () => {
    expect(formatLiveCountdown(BASE_NOW + MS_PER_HOUR + 5 * MS_PER_SECOND, BASE_NOW)).toBe('01:00:05');
    expect(formatLiveCountdown(BASE_NOW + MS_PER_DAY + 3 * MS_PER_HOUR, BASE_NOW)).toBe('1d 3h');
  });
});

describe('formatCompactIsk, formatRelativeTime, and formatActivityName', () => {
  const BASE_NOW = 1700000000000;

  it('formats ISK magnitudes cleanly and handles -0 and tier promotion boundaries', () => {
    expect(formatCompactIsk(1_250_000_000_000)).toBe('1.25T');
    expect(formatCompactIsk(9_830_000_000)).toBe('9.83B');
    expect(formatCompactIsk(450_500_000)).toBe('450.5M');
    expect(formatCompactIsk(12_400)).toBe('12K');
    expect(formatCompactIsk(500)).toBe('500');
    expect(formatCompactIsk(-0)).toBe('0');
    expect(formatCompactIsk(-0.2)).toBe('0');
    expect(formatCompactIsk(999_500)).toBe('1.0M');
    expect(formatCompactIsk(999_950_000)).toBe('1.00B');
    expect(formatCompactIsk(999_995_000_000)).toBe('1.00T');
    expect(formatCompactIsk(Number.NaN)).toBe('0');
    expect(formatCompactIsk(Number.POSITIVE_INFINITY)).toBe('0');
    expect(formatCompactSp(999_500)).toBe('1.0M');
    expect(formatCompactSp(999_950_000)).toBe('1.00B');
    expect(formatCompactSp(Number.NaN)).toBe('0');
  });

  it('formats relative poll timestamps cleanly', () => {
    expect(formatRelativeTime(null, BASE_NOW)).toBe('Pending');
    expect(formatRelativeTime(BASE_NOW, BASE_NOW)).toBe('Just now');
    expect(formatRelativeTime(BASE_NOW - 12 * MS_PER_SECOND, BASE_NOW)).toBe('12s ago');
    expect(formatRelativeTime(BASE_NOW - 3 * MS_PER_MINUTE, BASE_NOW)).toBe('3m ago');
    expect(formatRelativeTime(BASE_NOW - 2 * MS_PER_HOUR, BASE_NOW)).toBe('2h ago');
  });

  it('maps EVE industry activity IDs with safe fallback', () => {
    expect(formatActivityName(1)).toBe('Manufacturing');
    expect(formatActivityName(9)).toBe('Reactions');
    expect(formatActivityName(99)).toBe('Activity 99');
  });
});
