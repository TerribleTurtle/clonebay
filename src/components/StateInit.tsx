"use client";

import { StatePersistenceService } from '../services/StatePersistenceService';
import { getWindowHostname, isLegacyHost } from '../utils/legacyHost';

if (typeof window !== 'undefined' && !isLegacyHost(getWindowHostname())) {
  StatePersistenceService.init();
}

export function StateInit() {
  return null;
}
