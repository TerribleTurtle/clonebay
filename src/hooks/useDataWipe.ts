import { clearAuthDictionary } from '../auth/AuthRepository';
import { useAppRouter } from '../lib/navigation';
import { BrowserStorageService } from '../services/BrowserStorageService';
import { StatePersistenceService } from '../services/StatePersistenceService';
import { WorkerService } from '../services/WorkerService';
import { logger } from '../utils/logger';

export function useDataWipe() {
  const router = useAppRouter();

  const handleWipeData = async (confirmMessage: string): Promise<boolean> => {
    if (!window.confirm(confirmMessage)) {
      return false;
    }

    StatePersistenceService.bumpWipeEpoch();

    try {
      let preClearError: unknown = null;
      try {
        WorkerService.getManager().stop();
      } catch (stopErr) {
        logger.error("Failed to stop worker during data wipe", stopErr);
        preClearError = stopErr;
      } finally {
        StatePersistenceService.cancelAll();
        try {
          StatePersistenceService.resetAllStores();
        } catch (resetErr) {
          logger.error("Failed to reset stores during data wipe", resetErr);
          if (preClearError === null) {
            preClearError = resetErr;
          }
        } finally {
          try {
            BrowserStorageService.clearAllStorage();
          } catch (storageErr) {
            logger.error("Failed to clear browser storage during data wipe", storageErr);
            if (preClearError === null) {
              preClearError = storageErr;
            }
          } finally {
            StatePersistenceService.cancelAll();
          }
        }
      }

      await clearAuthDictionary();
      if (preClearError !== null) {
        throw preClearError;
      }
      router.push("/");
      return true;
    } catch (err) {
      logger.error("Failed to wipe local data", err);
      StatePersistenceService.cancelAll();
      window.alert("CRITICAL ERROR: Failed to wipe data. Tokens may still exist.");
      return false;
    }
  };

  return { handleWipeData };
}
