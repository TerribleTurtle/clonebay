import * as AuthRepository from '../auth/AuthRepository';
import { deleteCharacterNotifications } from '../repositories/NotificationRepository';
import { deleteCharacterWalletJournal } from '../repositories/WalletJournalRepository';
import { deleteCachedCharacterEsiData } from './esi/esiCache';
import { removeCharacterFromNameCache } from './NameCacheService';
import { useBoundStore } from '../store/useBoundStore';
import type { CharacterStatus } from '../store/slices/types';
import { useCharacterConfigStore } from '../store/useCharacterConfigStore';
import { useLogStore } from '../store/useLogStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { SettingsRepository } from '../repositories/SettingsRepository';
import { StatePersistenceService } from './StatePersistenceService';
import { WorkerService } from './WorkerService';
import { mockFleet } from '../utils/mockFleet';
import { logger } from '../utils/logger';

function extractCharacterCorpIds(status: CharacterStatus | undefined): number[] {
  if (!status?.structures) {
    return [];
  }
  return Array.from(new Set(status.structures.map((s) => s.corporation_id)));
}

export class CharacterService {
  static refreshFleet(): void {
    WorkerService.getManager().restartIfRunning();
  }

  static async removeAndReload(id: string): Promise<void> {
    try {
      WorkerService.getManager().stop();
      const isMockMode = useSettingsStore.getState().isMockMode;
      const currentCharacters = useBoundStore.getState().characters;
      const removedCharacterName = currentCharacters[id]?.name;
      const removedCorpIds = extractCharacterCorpIds(currentCharacters[id]);
      const remainingCharacterIds = Object.keys(currentCharacters).filter((charId) => charId !== id);
      const retainedCorpIds = remainingCharacterIds.flatMap((charId) =>
        extractCharacterCorpIds(currentCharacters[charId])
      );

      if (!isMockMode) {
        await AuthRepository.removeCharacter(id);
        await Promise.all([
          deleteCharacterNotifications(id),
          deleteCharacterWalletJournal(id),
          deleteCachedCharacterEsiData(id, {
            remainingCharacterIds,
            removedCorpIds,
            retainedCorpIds,
          }),
          removeCharacterFromNameCache(id, remainingCharacterIds.length === 0),
        ]);
      }
      useBoundStore.getState().deleteCharacterState(id);
      useCharacterConfigStore.getState().deleteCharacterConfig(id);
      useLogStore.getState().scrubCharacterLogs(id, removedCharacterName);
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
      if (newMockMode) {
        StatePersistenceService.flush();
      }
      for (const pilot of mockFleet) {
        useCharacterConfigStore.getState().deleteCharacterConfig(pilot.characterId);
        useLogStore.getState().scrubCharacterLogs(pilot.characterId, pilot.characterName);
      }
      if (!newMockMode) {
        useBoundStore.getState().clearAll();
      }
      await Promise.all(
        mockFleet.flatMap((pilot) => [
          deleteCharacterNotifications(pilot.characterId),
          deleteCharacterWalletJournal(pilot.characterId),
          deleteCachedCharacterEsiData(pilot.characterId),
        ])
      );
      SettingsRepository.setMockMode(newMockMode);
      useSettingsStore.getState().setMockMode(newMockMode);
      if (newMockMode) {
        useBoundStore.getState().clearAll();
      } else {
        StatePersistenceService.restoreLiveBoundStore();
      }
      StatePersistenceService.flush();
    } catch (error) {
      logger.error("Failed to toggle mock mode:", error);
      throw error;
    }
  }
}
