import { useRouter } from 'next/navigation';
import { clearAuthDictionary } from '../auth/AuthRepository';
import { BrowserStorageService } from '../services/BrowserStorageService';
import { StatePersistenceService } from '../services/StatePersistenceService';
import { WorkerService } from '../services/WorkerService';
import { logger } from '../utils/logger';

export function useDataWipe() {
  const router = useRouter();

  const handleWipeData = async (confirmMessage: string): Promise<boolean> => {
    if (!window.confirm(confirmMessage)) {
      return false;
    }

    try {
      WorkerService.getManager().stop();
      StatePersistenceService.cancelAll();
      await clearAuthDictionary();
      StatePersistenceService.resetAllStores();
      BrowserStorageService.clearAllStorage();
      StatePersistenceService.cancelAll();
      router.push("/");
      return true;
    } catch (err) {
      logger.error("Failed to wipe local data", err);
      window.alert("CRITICAL ERROR: Failed to wipe data. Tokens may still exist.");
      return false;
    }
  };

  return { handleWipeData };
}
