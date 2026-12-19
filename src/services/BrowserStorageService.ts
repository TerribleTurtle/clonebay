import { createJSONStorage } from 'zustand/middleware';
import { dummyStorage } from '../utils/storageAdapter';
import { logger } from '../utils/logger';

const WIPE_BROADCAST_SENTINEL_KEY = '__clonebay_wipe__';

export class BrowserStorageService {
  static clearAllStorage(): void {
    if (typeof window === 'undefined') {
      return;
    }

    let firstError: unknown = null;

    try {
      if (window.localStorage.length === 0) {
        try {
          window.localStorage.setItem(WIPE_BROADCAST_SENTINEL_KEY, '1');
        } catch (sentinelError: unknown) {
          logger.warn('Failed to write cross-tab wipe sentinel to localStorage:', sentinelError);
        }
      }
      window.localStorage.clear();
    } catch (e: unknown) {
      logger.error('Failed to clear localStorage:', e);
      firstError = e;
    }

    try {
      window.sessionStorage.clear();
    } catch (e: unknown) {
      logger.error('Failed to clear sessionStorage:', e);
      if (firstError === null) {
        firstError = e;
      }
    }

    if (firstError !== null) {
      throw firstError;
    }
  }

  static getZustandStorage() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return createJSONStorage(() => window.localStorage);
      }
    } catch (e: unknown) {
      logger.error('Failed to access localStorage:', e);
      throw e;
    }
    return createJSONStorage(() => dummyStorage);
  }
}
