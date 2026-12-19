import * as AuthRepository from '../auth/AuthRepository';
import { deleteCharacterNotifications } from '../repositories/NotificationRepository';
import { deleteCharacterWalletJournal } from '../repositories/WalletJournalRepository';
import { deleteCachedCharacterEsiData } from './esi/esiCache';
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
  static async removeAndReload(id: string): Promise<void> {
    try {
      WorkerService.getManager().stop();
      const currentCharacters = useBoundStore.getState().characters;
      const removedCorpIds = extractCharacterCorpIds(currentCharacters[id]);
      const remainingCharacterIds = Object.keys(currentCharacters).filter((charId) => charId !== id);
      const retainedCorpIds = remainingCharacterIds.flatMap((charId) =>
        extractCharacterCorpIds(currentCharacters[charId])
      );

      await AuthRepository.removeCharacter(id);
      await Promise.all([
        deleteCharacterNotifications(id),
        deleteCharacterWalletJournal(id),
        deleteCachedCharacterEsiData(id, {
          remainingCharacterIds,
          removedCorpIds,
          retainedCorpIds,
        }),
      ]);
      useBoundStore.getState().deleteCharacterState(id);
      useCharacterConfigStore.getState().deleteCharacterConfig(id);
      useLogStore.getState().scrubCharacterLogs(id);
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
      for (const pilot of mockFleet) {
        useCharacterConfigStore.getState().deleteCharacterConfig(pilot.characterId);
        useLogStore.getState().scrubCharacterLogs(pilot.characterId);
      }
      SettingsRepository.setMockMode(newMockMode);
      useSettingsStore.getState().setMockMode(newMockMode);
      useBoundStore.getState().clearAll();
      StatePersistenceService.flush();
      await Promise.all(
        mockFleet.flatMap((pilot) => [
          deleteCharacterNotifications(pilot.characterId),
          deleteCharacterWalletJournal(pilot.characterId),
          deleteCachedCharacterEsiData(pilot.characterId),
        ])
      );
      window.location.reload();
    } catch (error) {
      logger.error("Failed to toggle mock mode:", error);
      throw error;
    }
  }
}
