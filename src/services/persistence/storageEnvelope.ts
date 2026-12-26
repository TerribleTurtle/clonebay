import { z } from 'zod';
import {
  PersistedEnvelopeSchema,
  PersistedSettingsStateSchema,
  type PersistedEnvelope,
  type PersistedSettingsState,
} from '../../schemas/storage';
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

export function reportPersistedStoreError(
  key: string,
  message: string,
  detail?: unknown
): void {
  if (key === LOG_STORE_KEY) {
    logger.devWarn(message, detail);
  } else {
    logger.error(message, detail);
  }
}

export function parsePersistedEnvelope(
  key: string,
  rawValue: string
): PersistedEnvelope | null {
  try {
    // eslint-disable-next-line no-restricted-syntax
    const parsed: unknown = JSON.parse(rawValue);
    const result = PersistedEnvelopeSchema.safeParse(parsed);
    if (result.success) {
      return result.data;
    }
    reportPersistedStoreError(
      key,
      `Invalid persisted state payload for ${key}`,
      result.error
    );
  } catch (e) {
    if (key === LOG_STORE_KEY) {
      logger.devWarn(`Failed to parse store ${key}`, e);
    } else {
      logger.error(`Failed to parse store ${key}`, e);
    }
  }
  return null;
}

export function parsePersistedStoreState<T>(
  key: string,
  rawValue: string,
  schema: z.ZodType<T>
): { state: T; isMockMode?: boolean } | null {
  const envelope = parsePersistedEnvelope(key, rawValue);
  if (!envelope) {
    return null;
  }
  const stateResult = schema.safeParse(envelope.state);
  if (!stateResult.success) {
    reportPersistedStoreError(
      key,
      `Invalid persisted state payload for ${key}`,
      stateResult.error
    );
    return null;
  }
  return envelope.isMockMode !== undefined
    ? { state: stateResult.data, isMockMode: envelope.isMockMode }
    : { state: stateResult.data };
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
  const parsed = parsePersistedStoreState(
    SETTINGS_STORE_KEY,
    rawSettings,
    PersistedSettingsStateSchema
  );
  if (parsed && typeof parsed.state.isMockMode === 'boolean') {
    return parsed.state.isMockMode;
  }
  return null;
}

export function extractSettingsThresholds(state: PersistedSettingsState) {
  return {
    walletYellowThreshold: state.walletYellowThreshold,
    walletRedThreshold: state.walletRedThreshold,
    ...(state.sortBy !== undefined ? { sortBy: state.sortBy } : {}),
    ...(state.tableDensity !== undefined ? { tableDensity: state.tableDensity } : {}),
    ...(state.audioAlertsEnabled !== undefined
      ? { audioAlertsEnabled: state.audioAlertsEnabled }
      : {}),
    ...(state.desktopAlertsEnabled !== undefined
      ? { desktopAlertsEnabled: state.desktopAlertsEnabled }
      : {}),
  };
}
