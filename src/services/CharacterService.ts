import * as AuthRepository from '../auth/AuthRepository';
import { deleteCharacterNotifications } from '../repositories/NotificationRepository';
import { deleteCharacterWalletJournal } from '../repositories/WalletJournalRepository';
import { deleteCachedCharacterEsiData } from './esi/esiCache';
import { useBoundStore } from '../store/useBoundStore';
import { useCharacterConfigStore } from '../store/useCharacterConfigStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { SettingsRepository } from '../repositories/SettingsRepository';
import { StatePersistenceService } from './StatePersistenceService';
import { WorkerService } from './WorkerService';
import { logger } from '../utils/logger';

export class CharacterService {
  static async removeAndReload(id: string): Promise<void> {
    try {
      WorkerService.getManager().stop();
      await AuthRepository.removeCharacter(id);
      await Promise.all([
        deleteCharacterNotifications(id),
        deleteCharacterWalletJournal(id),
        deleteCachedCharacterEsiData(id),
      ]);
      useBoundStore.getState().deleteCharacterState(id);
      useCharacterConfigStore.getState().deleteCharacterConfig(id);
      StatePersistenceService.flush();
      window.location.reload();
    } catch (error) {
      logger.error(`Failed to remove character ${id}:`, error);
      throw error;
    }
  }

  static async toggleMockMode(currentMode: boolean): Promise<void> {
    try {
      WorkerService.getManager().stop();
      const newMockMode = !currentMode;
      SettingsRepository.setMockMode(newMockMode);
      useSettingsStore.getState().setMockMode(newMockMode);
      useBoundStore.getState().clearAll();
      StatePersistenceService.flush();
      window.location.reload();
    } catch (error) {
      logger.error("Failed to toggle mock mode:", error);
      throw error;
    }
  }
}
