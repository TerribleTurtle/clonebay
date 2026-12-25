import { DashboardStatus, DEFAULT_WALLET_MIN_THRESHOLD } from './core';

/**
 * Calculates the status of a character's wallet.
 * - OFFLINE: ISK balance is unknown (undefined, null, or non-finite).
 * - RED: ISK is strictly below the red threshold (default 100M).
 * - YELLOW: yellowThreshold is provided, yellowThreshold > redThreshold, and redThreshold <= ISK < yellowThreshold.
 * - GREEN: ISK meets or exceeds the effective yellow/red threshold.
 *
 * Partial-override inversion guard: if a per-character override produces yellowThreshold <= redThreshold,
 * the red threshold takes precedence and the yellow band collapses cleanly.
 */
export function calculateWalletStatus(
  isk?: number | null,
  redThreshold: number = DEFAULT_WALLET_MIN_THRESHOLD,
  yellowThreshold?: number
): DashboardStatus {
  if (isk === undefined || isk === null || !Number.isFinite(isk)) {
    return 'Offline';
  }
  if (isk < redThreshold) {
    return 'Red';
  }
  if (yellowThreshold !== undefined && yellowThreshold > redThreshold && isk < yellowThreshold) {
    return 'Yellow';
  }
  return 'Green';
}
