import { useBoundStore } from '../../store/useBoundStore';
import { useCharacterConfigStore } from '../../store/useCharacterConfigStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { safeLocalStorage } from '../../utils/storageAdapter';
import { logger } from '../../utils/logger';
import { WorkerService } from '../WorkerService';
import {
  BOUND_STORE_KEY,
  CONFIG_STORE_KEY,
  MOCK_MODE_KEY,
  SETTINGS_STORE_KEY,
  extractSettingsThresholds,
  isPlainObject,
  parsePersistedEnvelope,
  readPersistedMockMode,
} from './storageEnvelope';

export interface ReconcilerHooks {
  cancelKey: (key: string) => void;
  cancelAll: () => void;
  resetAllStores: () => void;
  withReconcilingGuard: (fn: () => void) => void;
}

function reconcileCharacters(
  nextCharacters: ReturnType<typeof useBoundStore.getState>['characters'],
  lastPolled: number | null
) {
  const removedAny = Object.keys(useBoundStore.getState().characters).some(
    (id) => !(id in nextCharacters)
  );
  useBoundStore.setState({ characters: nextCharacters, lastPolled });
  if (removedAny) WorkerService.getManager().restartIfRunning();
}

function applyCrossTabModeSwitch(nextMockMode: boolean, hooks: ReconcilerHooks) {
  hooks.withReconcilingGuard(() => {
    hooks.cancelAll();
    try {
      WorkerService.getManager().stop();
    } finally {
      useSettingsStore.getState().setMockMode(nextMockMode);
      useBoundStore.setState({ characters: {}, lastPolled: null });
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
    hooks.withReconcilingGuard(() => reconcileCharacters({}, null));
    return;
  }
  const envelope = parsePersistedEnvelope(BOUND_STORE_KEY, rawValue);
  if (!envelope) return;
  if (envelope.isMockMode !== undefined && envelope.isMockMode !== activeMockMode) {
    return;
  }
  if (!isPlainObject(envelope.state.characters)) {
    logger.error(`Invalid persisted state payload for ${BOUND_STORE_KEY}`);
    return;
  }
  const lastPolled =
    typeof envelope.state.lastPolled === 'number' || envelope.state.lastPolled === null
      ? envelope.state.lastPolled
      : useBoundStore.getState().lastPolled;
  hooks.cancelKey(BOUND_STORE_KEY);
  hooks.withReconcilingGuard(() =>
    reconcileCharacters(envelope.state.characters, lastPolled)
  );
}

function reconcileConfigStore(rawValue: string | null, hooks: ReconcilerHooks) {
  hooks.cancelKey(CONFIG_STORE_KEY);
  if (rawValue === null) {
    hooks.withReconcilingGuard(() => useCharacterConfigStore.setState({ configs: {} }));
    return;
  }
  const envelope = parsePersistedEnvelope(CONFIG_STORE_KEY, rawValue);
  if (!envelope) return;
  if (isPlainObject(envelope.state.configs)) {
    hooks.withReconcilingGuard(() =>
      useCharacterConfigStore.setState({ configs: envelope.state.configs })
    );
  } else {
    logger.error(`Invalid persisted state payload for ${CONFIG_STORE_KEY}`);
  }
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
  const envelope = parsePersistedEnvelope(SETTINGS_STORE_KEY, rawValue);
  if (!envelope) return;
  const thresholds = extractSettingsThresholds(envelope.state);
  if (Object.keys(thresholds).length > 0) {
    hooks.withReconcilingGuard(() => useSettingsStore.setState(thresholds));
  }
  const rawMock = safeLocalStorage.getItem(MOCK_MODE_KEY);
  const effectiveMockMode =
    rawMock !== null
      ? rawMock === 'true'
      : typeof envelope.state.isMockMode === 'boolean'
        ? envelope.state.isMockMode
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
      } finally {
        hooks.resetAllStores();
      }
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
  }
}
