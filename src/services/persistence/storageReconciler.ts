import { clearAuthDictionary } from '../../auth/AuthRepository';
import { deleteCharacterNotifications } from '../../repositories/NotificationRepository';
import { deleteCharacterWalletJournal } from '../../repositories/WalletJournalRepository';
import {
  PersistedBoundStateSchema,
  PersistedConfigStateSchema,
  PersistedLogStateSchema,
  PersistedSettingsStateSchema,
  type CharacterStatus,
} from '../../schemas/storage';
import { useBoundStore, resetSerializedCharacterCache } from '../../store/useBoundStore';
import { useCharacterConfigStore } from '../../store/useCharacterConfigStore';
import { useLogStore } from '../../store/useLogStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { safeLocalStorage } from '../../utils/storageAdapter';
import { logger } from '../../utils/logger';
import { deleteCachedCharacterEsiData } from '../esi/esiCache';
import { removeCharacterFromNameCache } from '../NameCacheService';
import { WorkerService } from '../WorkerService';
import {
  BOUND_STORE_KEY,
  CONFIG_STORE_KEY,
  LOG_STORE_KEY,
  MOCK_MODE_KEY,
  SETTINGS_STORE_KEY,
  extractSettingsThresholds,
  parsePersistedStoreState,
  readPersistedMockMode,
} from './storageEnvelope';

export interface ReconcilerHooks {
  cancelKey: (key: string) => void;
  cancelAll: () => void;
  resetAllStores: () => void;
  clearWipeIdle: () => void;
  withReconcilingGuard: (fn: () => void) => void;
}

function isAuthPathname(): boolean {
  if (typeof window === 'undefined') return false;
  const pathname = window.location.pathname;
  return pathname === '/auth' || pathname.startsWith('/auth/');
}

function extractCorpIds(status: CharacterStatus | undefined): number[] {
  if (!status?.structures) {
    return [];
  }
  return Array.from(new Set(status.structures.map((s) => s.corporation_id)));
}

function reconcileCharacters(
  nextCharacters: ReturnType<typeof useBoundStore.getState>['characters'],
  lastPolled: number | null,
  hooks: ReconcilerHooks
) {
  const prevCharacters = useBoundStore.getState().characters;
  const removedIds = Object.keys(prevCharacters).filter((id) => !(id in nextCharacters));
  const remainingCharacterIds = Object.keys(nextCharacters);
  const retainedCorpIds = remainingCharacterIds.flatMap((id) => extractCorpIds(nextCharacters[id]));
  const removedCorpIdsByChar = new Map<string, number[]>(
    removedIds.map((id) => [id, extractCorpIds(prevCharacters[id])])
  );
  const removedNamesByChar = new Map<string, string | undefined>(
    removedIds.map((id) => [id, prevCharacters[id]?.name])
  );

  resetSerializedCharacterCache();
  useBoundStore.setState({ characters: nextCharacters, lastPolled });
  resetSerializedCharacterCache();

  const isMockMode = useSettingsStore.getState().isMockMode;

  if (removedIds.length > 0) {
    hooks.cancelKey(LOG_STORE_KEY);
    WorkerService.getManager().restartIfRunning();
    for (const removedId of removedIds) {
      useLogStore.getState().scrubCharacterLogs(removedId, removedNamesByChar.get(removedId));
      if (!isMockMode) {
        const removedCorpIds = removedCorpIdsByChar.get(removedId) ?? [];
        Promise.all([
          deleteCharacterNotifications(removedId),
          deleteCharacterWalletJournal(removedId),
          deleteCachedCharacterEsiData(removedId, {
            remainingCharacterIds,
            removedCorpIds,
            retainedCorpIds,
          }),
          removeCharacterFromNameCache(removedId, remainingCharacterIds.length === 0),
        ]).catch((err: unknown) => {
          logger.error(`Failed to re-clean deleted character ${removedId} on cross-tab reconciliation`, err);
        });
      }
    }
  } else if (!isMockMode && remainingCharacterIds.length > 0) {
    hooks.clearWipeIdle();
    if (!isAuthPathname()) {
      try {
        WorkerService.getManager().start(false);
      } catch (err: unknown) {
        logger.error('Failed to start idle worker on cross-tab live pilot reconciliation', err);
      }
    }
  }
}

function applyCrossTabModeSwitch(nextMockMode: boolean, hooks: ReconcilerHooks) {
  hooks.withReconcilingGuard(() => {
    hooks.cancelAll();
    try {
      WorkerService.getManager().stop();
    } finally {
      useSettingsStore.getState().setMockMode(nextMockMode);
      resetSerializedCharacterCache();
      useBoundStore.setState({ characters: {}, lastPolled: null });
      resetSerializedCharacterCache();
      hooks.cancelAll();
    }
  });
  if (typeof window !== 'undefined') {
    window.location.reload();
  }
}

function reconcileBoundStore(rawValue: string | null, hooks: ReconcilerHooks) {
  const persistedMockMode = readPersistedMockMode();
  const activeMockMode = useSettingsStore.getState().isMockMode;
  if (persistedMockMode !== null && persistedMockMode !== activeMockMode) {
    applyCrossTabModeSwitch(persistedMockMode, hooks);
    return;
  }
  if (rawValue === null) {
    hooks.cancelKey(BOUND_STORE_KEY);
    hooks.cancelKey(LOG_STORE_KEY);
    hooks.withReconcilingGuard(() => reconcileCharacters({}, null, hooks));
    return;
  }
  const parsed = parsePersistedStoreState(
    BOUND_STORE_KEY,
    rawValue,
    PersistedBoundStateSchema
  );
  if (!parsed) return;
  if (parsed.isMockMode !== undefined && parsed.isMockMode !== activeMockMode) {
    return;
  }
  const lastPolled =
    parsed.state.lastPolled !== undefined
      ? parsed.state.lastPolled
      : useBoundStore.getState().lastPolled;
  hooks.cancelKey(BOUND_STORE_KEY);
  hooks.withReconcilingGuard(() =>
    reconcileCharacters(parsed.state.characters, lastPolled, hooks)
  );
}

function reconcileLogStore(rawValue: string | null, hooks: ReconcilerHooks) {
  hooks.cancelKey(LOG_STORE_KEY);
  if (rawValue === null) {
    hooks.withReconcilingGuard(() => useLogStore.setState({ logs: [] }));
    return;
  }
  const parsed = parsePersistedStoreState(
    LOG_STORE_KEY,
    rawValue,
    PersistedLogStateSchema
  );
  if (!parsed) return;
  hooks.withReconcilingGuard(() =>
    useLogStore.setState({ logs: parsed.state.logs })
  );
}

function reconcileConfigStore(rawValue: string | null, hooks: ReconcilerHooks) {
  hooks.cancelKey(CONFIG_STORE_KEY);
  if (useSettingsStore.getState().isMockMode) {
    return;
  }
  if (rawValue === null) {
    hooks.withReconcilingGuard(() => useCharacterConfigStore.setState({ configs: {} }));
    return;
  }
  const parsed = parsePersistedStoreState(
    CONFIG_STORE_KEY,
    rawValue,
    PersistedConfigStateSchema
  );
  if (!parsed) return;
  hooks.withReconcilingGuard(() =>
    useCharacterConfigStore.setState({ configs: parsed.state.configs })
  );
}

function reconcileSettingsStore(rawValue: string | null, hooks: ReconcilerHooks) {
  hooks.cancelKey(SETTINGS_STORE_KEY);
  if (rawValue === null) {
    const fallbackMock = safeLocalStorage.getItem(MOCK_MODE_KEY) === 'true';
    const hadModeMismatch = fallbackMock !== useSettingsStore.getState().isMockMode;
    hooks.withReconcilingGuard(() => {
      useSettingsStore.getState().resetToDefaults();
      useSettingsStore.getState().setMockMode(fallbackMock);
    });
    if (hadModeMismatch) {
      applyCrossTabModeSwitch(fallbackMock, hooks);
    }
    return;
  }
  const parsed = parsePersistedStoreState(
    SETTINGS_STORE_KEY,
    rawValue,
    PersistedSettingsStateSchema
  );
  if (!parsed) return;
  const thresholds = extractSettingsThresholds(parsed.state);
  hooks.withReconcilingGuard(() => useSettingsStore.setState(thresholds));
  const rawMock = safeLocalStorage.getItem(MOCK_MODE_KEY);
  const effectiveMockMode =
    rawMock !== null
      ? rawMock === 'true'
      : typeof parsed.state.isMockMode === 'boolean'
        ? parsed.state.isMockMode
        : null;
  if (effectiveMockMode !== null && effectiveMockMode !== useSettingsStore.getState().isMockMode) {
    applyCrossTabModeSwitch(effectiveMockMode, hooks);
  }
}

export function handleCrossTabStorageEvent(event: StorageEvent, hooks: ReconcilerHooks) {
  if (
    typeof window !== 'undefined' &&
    event.storageArea !== null &&
    event.storageArea !== window.localStorage
  ) {
    return;
  }
  if (event.key === null) {
    hooks.withReconcilingGuard(() => {
      try {
        WorkerService.getManager().stop();
      } catch (err: unknown) {
        logger.devWarn('Failed to stop worker on cross-tab wipe', err);
      } finally {
        hooks.resetAllStores();
      }
    });
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage.clear();
      } catch (err: unknown) {
        logger.devWarn('Failed to clear sessionStorage on cross-tab wipe', err);
      }
    }
    clearAuthDictionary().catch((err: unknown) => {
      logger.devWarn('Failed to clear auth dictionary on cross-tab wipe', err);
    });
    return;
  }
  if (event.key === MOCK_MODE_KEY) {
    hooks.cancelKey(SETTINGS_STORE_KEY);
    const nextMockMode = event.newValue === 'true';
    if (nextMockMode !== useSettingsStore.getState().isMockMode) {
      applyCrossTabModeSwitch(nextMockMode, hooks);
    }
    return;
  }
  if (event.key === SETTINGS_STORE_KEY) {
    reconcileSettingsStore(event.newValue, hooks);
  } else if (event.key === BOUND_STORE_KEY) {
    reconcileBoundStore(event.newValue, hooks);
  } else if (event.key === CONFIG_STORE_KEY) {
    reconcileConfigStore(event.newValue, hooks);
  } else if (event.key === LOG_STORE_KEY) {
    reconcileLogStore(event.newValue, hooks);
  }
}
