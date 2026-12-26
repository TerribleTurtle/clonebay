import { useLayoutEffect } from 'react';
import { StatePersistenceService } from '../services/StatePersistenceService';
import { getWindowHostname, isLegacyHost } from '../utils/legacyHost';

export function StateInit() {
  useLayoutEffect(() => {
    if (typeof window === 'undefined' || isLegacyHost(getWindowHostname())) {
      return;
    }
    StatePersistenceService.init();
    return () => {
      StatePersistenceService.cleanup();
    };
  }, []);

  return null;
}
