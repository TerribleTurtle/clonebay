import { safeLocalStorage } from '../../utils/storageAdapter';
import { logger } from '../../utils/logger';

export const BOUND_STORE_KEY = 'clonebay-storage';
export const CONFIG_STORE_KEY = 'eve-character-config-storage';
export const LOG_STORE_KEY = 'eve-log-store';
export const SETTINGS_STORE_KEY = 'clonebay-settings';
export const MOCK_MODE_KEY = 'eve_mock_mode';

export interface PendingStoreWrite {
  state: unknown;
  isMockMode?: boolean;
}

export function isPlainObject(val: unknown): boolean {
  return typeof val === 'object' && val !== null && !Array.isArray(val);
}

export function parsePersistedEnvelope(key: string, rawValue: string) {
  try {
    // eslint-disable-next-line no-restricted-syntax
    const parsed = JSON.parse(rawValue);
    if (isPlainObject(parsed) && isPlainObject(parsed.state)) {
      const isMockMode = typeof parsed.isMockMode === 'boolean' ? parsed.isMockMode : undefined;
      return {
        state: parsed.state,
        isMockMode,
      };
    }
    logger.error(`Invalid persisted state payload for ${key}`);
  } catch (e) {
    logger.error(`Failed to parse store ${key}`, e);
  }
  return null;
}

export function readPersistedMockMode(): boolean | null {
  const rawMock = safeLocalStorage.getItem(MOCK_MODE_KEY);
  if (rawMock !== null) {
    return rawMock === 'true';
  }
  const rawSettings = safeLocalStorage.getItem(SETTINGS_STORE_KEY);
  if (!rawSettings) {
    return null;
  }
  const envelope = parsePersistedEnvelope(SETTINGS_STORE_KEY, rawSettings);
  if (envelope && typeof envelope.state.isMockMode === 'boolean') {
    return envelope.state.isMockMode;
  }
  return null;
}

export function extractSettingsThresholds(state: Record<string, unknown>) {
  const partial: { walletYellowThreshold?: number; walletRedThreshold?: number } = {};
  const yellow = state['walletYellowThreshold'];
  const red = state['walletRedThreshold'];
  if (typeof yellow === 'number') {
    partial.walletYellowThreshold = yellow;
  }
  if (typeof red === 'number') {
    partial.walletRedThreshold = red;
  }
  return partial;
}
