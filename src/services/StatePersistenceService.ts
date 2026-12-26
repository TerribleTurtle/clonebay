import { z } from 'zod';
import {
  PersistedBoundStateSchema,
  PersistedConfigStateSchema,
  PersistedLogStateSchema,
  PersistedSettingsStateSchema,
} from '../schemas/storage';
import {
  useBoundStore,
  serializeCharacterState,
  resetSerializedCharacterCache,
} from '../store/useBoundStore';
import { useCharacterConfigStore } from '../store/useCharacterConfigStore';
import { useLogStore } from '../store/useLogStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { safeLocalStorage } from '../utils/storageAdapter';
import { logger } from '../utils/logger';
import {
  BOUND_STORE_KEY,
  CONFIG_STORE_KEY,
  LOG_STORE_KEY,
  MOCK_MODE_KEY,
  SETTINGS_STORE_KEY,
  parsePersistedStoreState,
  type PendingStoreWrite,
} from './persistence/storageEnvelope';
import { handleCrossTabStorageEvent } from './persistence/storageReconciler';

const DEBOUNCE_MS = 1000;

export class StatePersistenceService {
  private static unsubscribes: Array<() => void> = [];
  private static timers = new Map<string, ReturnType<typeof setTimeout>>();
  private static pendingStates = new Map<string, PendingStoreWrite>();
  private static isPersisting = false;
  private static isReconcilingFromStorage = false;
  private static wipeEpoch = 0;

  static getWipeEpoch(): number {
    return this.wipeEpoch;
  }

  static bumpWipeEpoch(): number {
    this.wipeEpoch += 1;
    return this.wipeEpoch;
  }

  private static persistKey(key: string, entry: PendingStoreWrite) {
    this.isPersisting = true;
    try {
      const payload =
        entry.isMockMode !== undefined
          ? { state: entry.state, version: 0, isMockMode: entry.isMockMode }
          : { state: entry.state, version: 0 };
      safeLocalStorage.setItem(key, JSON.stringify(payload));
    } catch (e) {
      if (key === LOG_STORE_KEY) logger.devWarn(`Failed to save store ${key}`, e);
      else logger.error(`Failed to save store ${key}`, e);
    } finally {
      this.isPersisting = false;
    }
  }

  private static clearTimers() {
    for (const timer of this.timers.values()) {
      clearTimeout(timer);
    }
    this.timers.clear();
  }

  private static cancelKey(key: string) {
    const existingTimer = this.timers.get(key);
    if (existingTimer !== undefined) {
      clearTimeout(existingTimer);
      this.timers.delete(key);
    }
    this.pendingStates.delete(key);
  }

  private static withReconcilingGuard(fn: () => void) {
    this.isReconcilingFromStorage = true;
    try {
      fn();
    } finally {
      this.isReconcilingFromStorage = false;
    }
  }

  private static saveStoreDebounced(key: string, state: unknown, isMockMode?: boolean) {
    if (this.isReconcilingFromStorage) return;
    this.cancelKey(key);
    const entry: PendingStoreWrite =
      isMockMode !== undefined ? { state, isMockMode } : { state };
    this.pendingStates.set(key, entry);
    const timer = setTimeout(() => {
      this.timers.delete(key);
      const nextEntry = this.pendingStates.get(key);
      if (!nextEntry) return;
      this.pendingStates.delete(key);
      this.persistKey(key, nextEntry);
    }, DEBOUNCE_MS);
    this.timers.set(key, timer);
  }

  private static handleStorageEvent = (event: StorageEvent) => {
    handleCrossTabStorageEvent(event, {
      cancelKey: (key) => this.cancelKey(key),
      cancelAll: () => this.cancelAll(),
      resetAllStores: () => this.resetAllStores(),
      withReconcilingGuard: (fn) => this.withReconcilingGuard(fn),
    });
  };

  static flush() {
    this.clearTimers();
    const entries = Array.from(this.pendingStates.entries());
    this.pendingStates.clear();
    const isMockMode = useSettingsStore.getState().isMockMode;
    for (const [key, nextEntry] of entries) {
      if (key === BOUND_STORE_KEY && isMockMode) continue;
      this.persistKey(key, nextEntry);
    }
  }

  static cancelAll() {
    this.clearTimers();
    this.pendingStates.clear();
  }

  static resetAllStores() {
    this.bumpWipeEpoch();
    this.cancelAll();
    resetSerializedCharacterCache();
    useBoundStore.setState({ characters: {}, lastPolled: null });
    resetSerializedCharacterCache();
    useCharacterConfigStore.setState({ configs: {} });
    useLogStore.getState().clearLogs();
    useSettingsStore.getState().resetToDefaults();
    this.cancelAll();
  }

  static init() {
    this.hydrate();
    this.subscribe();
  }

  static cleanup() {
    this.unsubscribes.forEach((unsub) => unsub());
    this.unsubscribes = [];
    this.cancelAll();
  }

  static restoreLiveBoundStore() {
    this.cancelKey(BOUND_STORE_KEY);
    this.withReconcilingGuard(() => {
      if (useSettingsStore.getState().isMockMode) {
        resetSerializedCharacterCache();
        useBoundStore.setState({ characters: {}, lastPolled: null });
        resetSerializedCharacterCache();
        return;
      }
      const rawBound = safeLocalStorage.getItem(BOUND_STORE_KEY);
      if (!rawBound) {
        resetSerializedCharacterCache();
        useBoundStore.setState({ characters: {}, lastPolled: null });
        resetSerializedCharacterCache();
        return;
      }
      const boundParsed = parsePersistedStoreState(
        BOUND_STORE_KEY,
        rawBound,
        PersistedBoundStateSchema
      );
      if (!boundParsed || boundParsed.isMockMode === true) {
        resetSerializedCharacterCache();
        useBoundStore.setState({ characters: {}, lastPolled: null });
        resetSerializedCharacterCache();
        return;
      }
      resetSerializedCharacterCache();
      useBoundStore.setState({
        characters: boundParsed.state.characters,
        lastPolled: boundParsed.state.lastPolled ?? null,
      });
      resetSerializedCharacterCache();
    });
  }

  static hydrate() {
    this.hydrateStore(CONFIG_STORE_KEY, PersistedConfigStateSchema, useCharacterConfigStore);
    this.hydrateStore(LOG_STORE_KEY, PersistedLogStateSchema, useLogStore);
    this.hydrateStore(SETTINGS_STORE_KEY, PersistedSettingsStateSchema, useSettingsStore);
    const rawMock = safeLocalStorage.getItem(MOCK_MODE_KEY);
    if (rawMock !== null) {
      useSettingsStore.getState().setMockMode(rawMock === 'true');
    }
    this.restoreLiveBoundStore();
  }

  private static hydrateStore<T extends Partial<S>, S>(
    key: string,
    schema: z.ZodType<T>,
    store: { setState: (partial: Partial<S>) => void }
  ) {
    const data = safeLocalStorage.getItem(key);
    if (!data) return;
    const parsed = parsePersistedStoreState(key, data, schema);
    if (parsed) {
      store.setState(parsed.state);
    }
  }

  static subscribe() {
    this.cleanup();

    if (typeof window !== 'undefined') {
      const handlePageHide = () => this.flush();
      window.addEventListener('storage', this.handleStorageEvent);
      window.addEventListener('pagehide', handlePageHide);
      this.unsubscribes.push(
        () => window.removeEventListener('storage', this.handleStorageEvent),
        () => window.removeEventListener('pagehide', handlePageHide)
      );
    }

    this.unsubscribes.push(
      useBoundStore.subscribe((state) => {
        if (this.isReconcilingFromStorage || useSettingsStore.getState().isMockMode) return;
        this.saveStoreDebounced(
          BOUND_STORE_KEY,
          serializeCharacterState(state),
          false
        );
      }),
      useCharacterConfigStore.subscribe((state) => {
        this.saveStoreDebounced(CONFIG_STORE_KEY, state);
      }),
      useLogStore.subscribe((state) => {
        if (this.isPersisting || this.isReconcilingFromStorage) return;
        this.saveStoreDebounced(LOG_STORE_KEY, state);
      }),
      useSettingsStore.subscribe((state) => {
        this.saveStoreDebounced(SETTINGS_STORE_KEY, state);
      })
    );
  }
}
