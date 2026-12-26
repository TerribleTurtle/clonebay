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
const RESET_UI_STORES_EVENT = 'clonebay:reset-ui-stores';
const WIPE_LOCK_NAME = 'clonebay_wipe_lifecycle_lock';

export class StatePersistenceService {
  private static unsubscribes: Array<() => void> = [];
  private static timers = new Map<string, ReturnType<typeof setTimeout>>();
  private static pendingStates = new Map<string, PendingStoreWrite>();
  private static wipeListeners = new Set<() => void>();
  private static isPersisting = false;
  private static isReconcilingFromStorage = false;
  private static isWiping = false;
  private static isWipedIdle = false;
  private static wipeEpoch = 0;

  private static notifyWipeListeners() {
    for (const listener of this.wipeListeners) {
      listener();
    }
  }

  static subscribeWipeState(listener: () => void): () => void {
    this.wipeListeners.add(listener);
    return () => {
      this.wipeListeners.delete(listener);
    };
  }

  static isWipeInProgress(): boolean {
    return this.isWiping;
  }

  static isWipedIdleState(): boolean {
    return this.isWipedIdle;
  }

  static clearWipeIdle(): void {
    if (!this.isWipedIdle) return;
    this.isWipedIdle = false;
    this.notifyWipeListeners();
  }

  static getWipeEpoch(): number {
    return this.wipeEpoch;
  }

  static bumpWipeEpoch(): number {
    this.wipeEpoch += 1;
    this.notifyWipeListeners();
    return this.wipeEpoch;
  }

  static beginWipe(): number {
    this.isWiping = true;
    this.isWipedIdle = true;
    this.cancelAll();
    return this.bumpWipeEpoch();
  }

  static endWipe(): void {
    this.cancelAll();
    if (!this.isWiping) return;
    this.isWiping = false;
    this.notifyWipeListeners();
  }

  static async withWipeLock<T>(mode: 'exclusive' | 'shared', fn: () => Promise<T>): Promise<T> {
    if (typeof navigator !== 'undefined' && navigator.locks && typeof navigator.locks.request === 'function') {
      return await navigator.locks.request(WIPE_LOCK_NAME, { mode }, async () => await fn());
    }
    return await fn();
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
    if (this.isReconcilingFromStorage || this.isWiping) return;
    this.cancelKey(key);
    const entry: PendingStoreWrite =
      isMockMode !== undefined ? { state, isMockMode } : { state };
    this.pendingStates.set(key, entry);
    const timer = setTimeout(() => {
      this.timers.delete(key);
      if (this.isWiping) {
        this.pendingStates.delete(key);
        return;
      }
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
      clearWipeIdle: () => this.clearWipeIdle(),
      withReconcilingGuard: (fn) => this.withReconcilingGuard(fn),
    });
  };

  static flush() {
    this.clearTimers();
    const entries = Array.from(this.pendingStates.entries());
    this.pendingStates.clear();
    if (this.isWiping) return;
    const isMockMode = useSettingsStore.getState().isMockMode;
    for (const [key, nextEntry] of entries) {
      if ((key === BOUND_STORE_KEY || key === CONFIG_STORE_KEY) && isMockMode) continue;
      this.persistKey(key, nextEntry);
    }
  }

  static cancelAll() {
    this.clearTimers();
    this.pendingStates.clear();
  }

  static resetAllStores() {
    this.isWipedIdle = true;
    this.bumpWipeEpoch();
    this.cancelAll();
    resetSerializedCharacterCache();
    useBoundStore.setState({ characters: {}, lastPolled: null });
    resetSerializedCharacterCache();
    useCharacterConfigStore.setState({ configs: {} });
    useLogStore.getState().clearLogs();
    useSettingsStore.getState().resetToDefaults();
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event(RESET_UI_STORES_EVENT));
    }
    this.cancelAll();
  }

  static init() {
    this.hydrate();
    this.subscribe();
  }

  private static clearSubscriptions() {
    this.unsubscribes.forEach((unsub) => unsub());
    this.unsubscribes = [];
    this.cancelAll();
  }

  static cleanup() {
    this.clearSubscriptions();
    if (this.isWiping || this.isWipedIdle) {
      this.isWiping = false;
      this.isWipedIdle = false;
      this.notifyWipeListeners();
    }
  }

  static restoreLiveConfigStore() {
    this.cancelKey(CONFIG_STORE_KEY);
    this.withReconcilingGuard(() => {
      if (useSettingsStore.getState().isMockMode) {
        useCharacterConfigStore.setState({ configs: {} });
        return;
      }
      const rawConfig = safeLocalStorage.getItem(CONFIG_STORE_KEY);
      if (!rawConfig) {
        useCharacterConfigStore.setState({ configs: {} });
        return;
      }
      const parsed = parsePersistedStoreState(
        CONFIG_STORE_KEY,
        rawConfig,
        PersistedConfigStateSchema
      );
      useCharacterConfigStore.setState({
        configs: parsed ? parsed.state.configs : {},
      });
    });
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
    this.hydrateStore(LOG_STORE_KEY, PersistedLogStateSchema, useLogStore);
    this.hydrateStore(SETTINGS_STORE_KEY, PersistedSettingsStateSchema, useSettingsStore);
    const rawMock = safeLocalStorage.getItem(MOCK_MODE_KEY);
    if (rawMock !== null) {
      useSettingsStore.getState().setMockMode(rawMock === 'true');
    }
    this.restoreLiveConfigStore();
    this.restoreLiveBoundStore();
    if (
      useSettingsStore.getState().isMockMode ||
      Object.keys(useBoundStore.getState().characters).length > 0
    ) {
      this.clearWipeIdle();
    }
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
    this.clearSubscriptions();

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
        if (Object.keys(state.characters).length > 0) {
          this.clearWipeIdle();
        }
        if (this.isReconcilingFromStorage || useSettingsStore.getState().isMockMode) return;
        this.saveStoreDebounced(
          BOUND_STORE_KEY,
          serializeCharacterState(state),
          false
        );
      }),
      useCharacterConfigStore.subscribe((state) => {
        if (this.isReconcilingFromStorage || useSettingsStore.getState().isMockMode) return;
        this.saveStoreDebounced(CONFIG_STORE_KEY, state);
      }),
      useLogStore.subscribe((state) => {
        if (this.isPersisting || this.isReconcilingFromStorage) return;
        this.saveStoreDebounced(LOG_STORE_KEY, state);
      }),
      useSettingsStore.subscribe((state) => {
        if (state.isMockMode) {
          this.clearWipeIdle();
        }
        this.saveStoreDebounced(SETTINGS_STORE_KEY, state);
      })
    );
  }
}
