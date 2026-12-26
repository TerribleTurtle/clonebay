import { DashboardStatus, YELLOW_THRESHOLD_PI_PERCENT, YELLOW_THRESHOLD_HOURS, MS_IN_HOUR } from './core';

export interface PiPinState {
  planetId: number;
  pinId?: number;
  isExtractor: boolean;
  extractorExpiryTime?: string | null;
  isStorage: boolean;
  storageCapacity?: number;
  storageUsed?: number;
  hasUnroutedMaterials: boolean;
}

export type PiAlert =
  | { type: 'dormant'; message: string }
  | { type: 'planet'; planetId: number; pinId?: number; message: string };

export function evaluateStorage(pin: PiPinState): { status: DashboardStatus; alert?: string } {
  if (!pin.isStorage || pin.storageCapacity === undefined || pin.storageUsed === undefined) {
    return { status: 'Green' };
  }

  if (
    !Number.isFinite(pin.storageCapacity) ||
    !Number.isFinite(pin.storageUsed) ||
    pin.storageCapacity < 0 ||
    pin.storageUsed < 0
  ) {
    return { status: 'Red', alert: 'Invalid Storage Metrics' };
  }

  if (pin.storageCapacity === 0 && pin.storageUsed > 0) {
    return { status: 'Red', alert: 'Storage Over Capacity' };
  } else if (pin.storageCapacity > 0) {
    const fillRatio = pin.storageUsed / pin.storageCapacity;
    if (fillRatio >= 1.0) {
      return { status: 'Red', alert: 'Storage Full' };
    } else if (fillRatio > YELLOW_THRESHOLD_PI_PERCENT) {
      return { status: 'Yellow', alert: 'Storage Almost Full' };
    }
  }
  return { status: 'Green' };
}

export function evaluateExtractor(pin: PiPinState, nowMs: number): { status: DashboardStatus; alert?: string; isActive: boolean } {
  if (!pin.isExtractor) {
    return { status: 'Green', isActive: false };
  }

  if (!pin.extractorExpiryTime) {
    return { status: 'Red', alert: 'Extractor Stopped', isActive: false };
  }

  if (!Number.isFinite(nowMs)) {
    return { status: 'Red', alert: 'Extraction Program Finished', isActive: false };
  }

  const expiry = Date.parse(pin.extractorExpiryTime);
  if (!Number.isFinite(expiry) || expiry <= nowMs) {
    return { status: 'Red', alert: 'Extraction Program Finished', isActive: false };
  }

  const remainingMs = expiry - nowMs;
  if (remainingMs < YELLOW_THRESHOLD_HOURS * MS_IN_HOUR) {
    return { status: 'Yellow', alert: 'Extraction Program Ending Soon', isActive: true };
  }

  return { status: 'Green', isActive: true };
}

function escalateStatus(current: DashboardStatus, next: DashboardStatus): DashboardStatus {
  if (current === 'Red' || next === 'Red') return 'Red';
  if (current === 'Yellow' || next === 'Yellow') return 'Yellow';
  return 'Green';
}

/**
 * Calculates the status of a character's Planetary Interaction (PI), evaluated per planet.
 * - RED: Extractors stopped, OR Storage 100% full, OR unrouted materials detected, OR a planet is dormant.
 * - YELLOW: Extraction program ending < 12 hours, OR Storage > 85% full.
 * - GREEN: Extractors active > 12 hours remaining, Storage nominal.
 *
 * @param pins - An array of PiPinState objects representing the character's PI pins.
 * @param nowMs - The current time in milliseconds since the UNIX epoch.
 * @returns The status and associated alerts for the PI setup.
 */
export function calculatePiStatus(
  pins: PiPinState[],
  nowMs: number
): { status: DashboardStatus; alerts: PiAlert[] } {
  const alerts: PiAlert[] = [];

  if (!pins || pins.length === 0) {
    // If no PI is setup, default to Offline (Grey)
    return { status: 'Offline', alerts };
  }

  if (!Number.isFinite(nowMs)) {
    return { status: 'Red', alerts: [{ type: 'dormant', message: 'Invalid Clock' }] };
  }

  const pinsByPlanet = new Map<number, PiPinState[]>();
  for (const pin of pins) {
    const group = pinsByPlanet.get(pin.planetId);
    if (group) {
      group.push(pin);
    } else {
      pinsByPlanet.set(pin.planetId, [pin]);
    }
  }

  let overallStatus: DashboardStatus = 'Green';

  for (const [planetId, planetPins] of pinsByPlanet.entries()) {
    let planetStatus: DashboardStatus = 'Green';
    let hasActiveExtractor = false;
    let totalStorageUsed = 0;
    let hasStorage = false;
    let hasValidStorageMetrics = true;

    for (const pin of planetPins) {
      const pinMeta = pin.pinId !== undefined ? { pinId: pin.pinId } : {};

      if (pin.hasUnroutedMaterials) {
        alerts.push({ type: 'planet', planetId, ...pinMeta, message: 'Unrouted Materials' });
        planetStatus = 'Red';
      }

      if (pin.isStorage && pin.storageCapacity !== undefined && pin.storageUsed !== undefined) {
        hasStorage = true;
        if (Number.isFinite(pin.storageUsed)) {
          totalStorageUsed += pin.storageUsed;
        } else {
          hasValidStorageMetrics = false;
        }
      }

      const storageEval = evaluateStorage(pin);
      if (storageEval.alert) {
        alerts.push({ type: 'planet', planetId, ...pinMeta, message: storageEval.alert });
        planetStatus = escalateStatus(planetStatus, storageEval.status);
      }

      const extractorEval = evaluateExtractor(pin, nowMs);
      if (extractorEval.isActive) {
        hasActiveExtractor = true;
      }
      if (extractorEval.alert) {
        alerts.push({ type: 'planet', planetId, ...pinMeta, message: extractorEval.alert });
        planetStatus = escalateStatus(planetStatus, extractorEval.status);
      }
    }

    // Per-planet dormancy: no active extractors and all storage on this planet is empty
    if (!hasActiveExtractor && hasStorage && hasValidStorageMetrics && totalStorageUsed === 0) {
      planetStatus = 'Red';
      alerts.push({ type: 'planet', planetId, message: 'Dormant' });
    }

    overallStatus = escalateStatus(overallStatus, planetStatus);
  }

  return { status: overallStatus, alerts };
}
