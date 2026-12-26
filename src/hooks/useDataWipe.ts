import { clearAuthDictionary } from '../auth/AuthRepository';
import { useAppRouter } from '../lib/navigation';
import { BrowserStorageService } from '../services/BrowserStorageService';
import { StatePersistenceService } from '../services/StatePersistenceService';
import { WorkerService } from '../services/WorkerService';
import { logger } from '../utils/logger';
import { toast } from './use-toast';
import { requestConfirm } from './useConfirm';

export function useDataWipe() {
  const router = useAppRouter();

  const handleWipeData = async (confirmMessage: string): Promise<boolean> => {
    const confirmed = await requestConfirm({
      title: 'Wipe Local Browser Data',
      description: confirmMessage,
      confirmLabel: 'Wipe All Data',
      cancelLabel: 'Cancel',
      variant: 'destructive',
    });

    if (!confirmed) {
      return false;
    }

    return StatePersistenceService.withWipeLock('exclusive', async () => {
      StatePersistenceService.beginWipe();

      try {
        let preClearError: unknown = null;
        try {
          WorkerService.getManager().stop();
        } catch (stopErr) {
          logger.error('Failed to stop worker during data wipe', stopErr);
          preClearError = stopErr;
        } finally {
          StatePersistenceService.cancelAll();
          try {
            StatePersistenceService.resetAllStores();
          } catch (resetErr) {
            logger.error('Failed to reset stores during data wipe', resetErr);
            if (preClearError === null) {
              preClearError = resetErr;
            }
          } finally {
            try {
              BrowserStorageService.clearAllStorage();
            } catch (storageErr) {
              logger.error('Failed to clear browser storage during data wipe', storageErr);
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
        router.push('/');
        return true;
      } catch (err) {
        logger.error('Failed to wipe local data', err);
        StatePersistenceService.cancelAll();
        toast({
          type: 'error',
          title: 'Data Wipe Failed',
          description: 'CRITICAL ERROR: Failed to wipe data. Tokens may still exist.',
        });
        return false;
      } finally {
        StatePersistenceService.endWipe();
      }
    });
  };

  return { handleWipeData };
}
