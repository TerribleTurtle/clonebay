import { useEffect, useRef } from 'react';
import { useBoundStore } from '../store/useBoundStore';
import { CharacterStatus, DEFAULT_OFFLINE_STATUS } from '../store/slices/types';
import { useLogStore } from '../store/useLogStore';
import { StatePersistenceService } from '../services/StatePersistenceService';
import { WorkerService } from '../services/WorkerService';
import { useSettingsStore } from '../store/useSettingsStore';
import { logger } from '../utils/logger';

const BATCH_FLUSH_DELAY_MS = 50;

export const useEsiWorkerManager = (enabled = true) => {
  const isMockMode = useSettingsStore((state) => state.isMockMode);
  const prevMockModeRef = useRef(isMockMode);

  useEffect(() => {
    if (!enabled) return;
    let unsubscribe: () => void;
    let flushTimeout: ReturnType<typeof setTimeout> | null = null;
    try {
      const manager = WorkerService.getManager();
      if (prevMockModeRef.current !== isMockMode) {
        prevMockModeRef.current = isMockMode;
        if (isMockMode) {
          useBoundStore.getState().clearAll();
        } else {
          StatePersistenceService.restoreLiveBoundStore();
        }
      }
      
      let pendingUpdates: Record<string, Partial<CharacterStatus>> = {};
      const clearPendingUpdates = () => {
        pendingUpdates = {};
        if (flushTimeout !== null) {
          clearTimeout(flushTimeout);
          flushTimeout = null;
        }
      };
      const flushUpdates = () => {
        const updatesToApply = pendingUpdates;
        pendingUpdates = {};
        flushTimeout = null;
        if (Object.keys(updatesToApply).length > 0) {
          useBoundStore.getState().updateMultipleCharacters(updatesToApply);
        }
      };
      
      const queueUpdate = (id: string, payload: Partial<CharacterStatus>) => {
        if (!pendingUpdates[id]) {
          pendingUpdates[id] = {};
        }
        pendingUpdates[id] = { ...pendingUpdates[id], ...payload };
        
        if (!flushTimeout) {
          flushTimeout = setTimeout(flushUpdates, BATCH_FLUSH_DELAY_MS);
        }
      };
      
      unsubscribe = manager.subscribe((message) => {
        if (message.type === 'WORKER_STOPPED' || message.type === 'PONG') {
          if (message.type === 'WORKER_STOPPED') {
            clearPendingUpdates();
          }
          return;
        }
        if (message.type === 'ESI_DATA_UPDATE') {
          const { payload } = message;
          const stateKey =
            payload.dataType === 'war'
              ? 'warStatus'
              : payload.dataType === 'structures'
                ? 'structureStatus'
                : payload.dataType;
          const updatePayload: Partial<CharacterStatus> = { [stateKey]: payload.status };
          if (payload.dataType === 'structures' && payload.status !== 'Offline' && Array.isArray(payload.data)) {
            updatePayload.structures = payload.data;
          }
          if (payload.dataType === 'skills' && payload.status !== 'Offline') {
            if (payload.skillsContext) updatePayload.skillsContext = payload.skillsContext;
            updatePayload.activeSkillFinishAt =
              payload.activeSkillFinishAt ?? payload.skillsContext?.activeSkillFinishAt;
            updatePayload.queueFinishAt =
              payload.queueFinishAt ?? payload.skillsContext?.queueFinishAt;
          }
          if (payload.dataType === 'pi' && payload.status !== 'Offline') {
            if (payload.piContext) updatePayload.piContext = payload.piContext;
            updatePayload.piTimers = payload.piTimers;
          }
          if (payload.dataType === 'industry' && payload.status !== 'Offline') {
            if (payload.indyContext) updatePayload.indyContext = payload.indyContext;
            updatePayload.indyTimers = payload.indyTimers;
          }
          if (payload.dataType === 'war') {
            const resolvedWarContext = payload.warContext ?? payload.data?.warContext;
            if (resolvedWarContext) updatePayload.warContext = resolvedWarContext;
          }
          if (payload.maxClones !== undefined) updatePayload.maxClones = payload.maxClones;
          queueUpdate(payload.characterId, updatePayload);
        } else if (message.type === 'ESI_METRICS_UPDATE') {
          const { characterId, ...metrics } = message.payload;
          queueUpdate(characterId, metrics);
        } else if (message.type === 'AUTH_SYNC') {
          const authenticatedSet = new Set<string>(message.payload.authenticatedIds);
          const currentCharacters = useBoundStore.getState().characters;
          const existingIds = Object.keys(currentCharacters);
          for (const charId of existingIds) {
            if (!authenticatedSet.has(charId)) {
              queueUpdate(charId, { ...DEFAULT_OFFLINE_STATUS, authExpired: true });
            }
          }
          for (const synced of message.payload.characters ?? []) {
            const existing = currentCharacters[synced.characterId];
            if (!existing) {
              queueUpdate(synced.characterId, {
                name: synced.characterName,
                ...(synced.scopes !== undefined ? { grantedScopes: synced.scopes } : {}),
              });
            } else if (!existing.name) {
              queueUpdate(synced.characterId, { name: synced.characterName });
            }
          }
        } else if (message.type === 'POLL_COMPLETE') {
          useBoundStore.getState().setLastPolled(message.timestamp);
        } else if (message.type === 'WORKER_LOG') {
          useLogStore.getState().addLog(message.payload);
        }
      });
      
      manager.start(isMockMode);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      logger.error(`[useEsiWorkerManager] Critical Failure: ESI Web Worker failed to initialize or start. Background polling is offline. Details: ${errorMessage}`, error);
      throw error; // Fail loudly
    }

    return () => {
      if (unsubscribe) {
        unsubscribe();
      }
      if (flushTimeout) clearTimeout(flushTimeout);
      WorkerService.getManager().stop();
    };
  }, [enabled, isMockMode]);
};
