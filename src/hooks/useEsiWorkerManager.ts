import { useEffect } from 'react';
import { WorkerOutboundMessageSchema } from '../schemas/worker';
import { useBoundStore } from '../store/useBoundStore';
import { CharacterStatus, DEFAULT_OFFLINE_STATUS } from '../store/slices/types';
import { useLogStore } from '../store/useLogStore';
import { WorkerService } from '../services/WorkerService';
import { useSettingsStore } from '../store/useSettingsStore';
import { logger } from '../utils/logger';

const BATCH_FLUSH_DELAY_MS = 50;

export const useEsiWorkerManager = () => {
  useEffect(() => {
    let unsubscribe: () => void;
    let flushTimeout: ReturnType<typeof setTimeout> | null = null;
    try {
      const manager = WorkerService.getManager();
      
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
      
      unsubscribe = manager.subscribe((event) => {
        const parsed = WorkerOutboundMessageSchema.safeParse(event.data);
        if (!parsed.success) {
          logger.error('[useEsiWorkerManager] Rejected invalid worker message', parsed.error);
          return;
        }
        const message = parsed.data;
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
          if (payload.dataType === 'skills' && payload.skillsContext) updatePayload.skillsContext = payload.skillsContext;
          if (payload.dataType === 'pi' && payload.piContext) updatePayload.piContext = payload.piContext;
          if (payload.dataType === 'industry' && payload.indyContext) updatePayload.indyContext = payload.indyContext;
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
          const existingIds = Object.keys(useBoundStore.getState().characters);
          for (const charId of existingIds) {
            if (!authenticatedSet.has(charId)) {
              queueUpdate(charId, { ...DEFAULT_OFFLINE_STATUS, authExpired: true });
            }
          }
        } else if (message.type === 'POLL_COMPLETE') {
          useBoundStore.getState().setLastPolled(message.timestamp);
        } else if (message.type === 'WORKER_LOG') {
          useLogStore.getState().addLog(message.payload);
        }
      });
      
      const isMock = useSettingsStore.getState().isMockMode;
      manager.start(isMock);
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
  }, []);
};
