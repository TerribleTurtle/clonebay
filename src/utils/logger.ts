import type { LogEntry, LogLevel } from '../schemas/storage';

export type { LogEntry, LogLevel };

export type LogListener = (log: LogEntry) => void;
const listeners: LogListener[] = [];

const SENSITIVE_KEYS = new Set([
  'authorization',
  'access_token',
  'accesstoken',
  'refresh_token',
  'refreshtoken',
  'id_token',
  'idtoken',
  'code_verifier',
  'codeverifier',
  'code_challenge',
  'codechallenge',
  'oauth_state',
  'oauthstate',
  'client_secret',
  'clientsecret',
  'cookie',
  'set-cookie',
  'x-api-key',
  'password',
]);

function isProductionEnv(): boolean {
  return Boolean(import.meta.env.PROD) || import.meta.env.MODE === 'production';
}

function redactString(input: string): string {
  return input
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]')
    .replace(/\beyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}(?:\.[A-Za-z0-9._-]*)?/g, '[REDACTED_JWT]')
    .replace(/(?<=[?&#])(code|state)=([^&\s#"']+)/gi, '$1=[REDACTED]')
    .replace(
      /(?<=[?&#\s,:;(]|^)(access_token|refresh_token|id_token|code_verifier|code_challenge|oauth_state|client_secret)\s*[:=]\s*([^&\s#"',;)\]]+)/gi,
      '$1=[REDACTED]'
    )
    .replace(
      /("(?:access_token|refresh_token|accessToken|refreshToken|id_token|idToken|code_verifier|codeVerifier|code_challenge|codeChallenge|oauth_state|oauthState|client_secret|clientSecret|authorization|cookie|set-cookie|x-api-key|password)"\s*:\s*")([^"]*)(")/gi,
      '$1[REDACTED]$3'
    );
}

interface ErrorLike {
  name: string;
  message: string;
  stack?: string;
  cause?: unknown;
}

function isErrorLike(value: object): value is ErrorLike {
  if (value instanceof Error) {
    return true;
  }
  if (typeof DOMException !== 'undefined' && value instanceof DOMException) {
    return true;
  }
  const tag = Object.prototype.toString.call(value);
  return (
    (tag === '[object Error]' || tag === '[object DOMException]') &&
    'name' in value &&
    'message' in value &&
    typeof value.name === 'string' &&
    typeof value.message === 'string'
  );
}

function sanitizeErrorValue(
  error: ErrorLike,
  activeAncestors: WeakSet<object>,
  memo: WeakMap<object, unknown>
): Record<string, unknown> {
  activeAncestors.add(error);
  try {
    const serialized: Record<string, unknown> = {
      name: redactString(error.name),
      message: redactString(error.message),
      ...(typeof error.stack === 'string' ? { stack: redactString(error.stack) } : {}),
    };
    const cause = 'cause' in error ? error.cause : undefined;
    if (cause !== undefined) {
      serialized['cause'] = sanitizeValue(cause, activeAncestors, memo);
    }
    for (const [key, entryVal] of Object.entries(error)) {
      if (key === 'name' || key === 'message' || key === 'stack' || key === 'cause') {
        continue;
      }
      if (SENSITIVE_KEYS.has(key.toLowerCase())) {
        serialized[key] = '[REDACTED]';
      } else {
        serialized[key] = sanitizeValue(entryVal, activeAncestors, memo);
      }
    }
    memo.set(error, serialized);
    return serialized;
  } finally {
    activeAncestors.delete(error);
  }
}

function sanitizeValue(
  value: unknown,
  activeAncestors: WeakSet<object>,
  memo: WeakMap<object, unknown>
): unknown {
  if (typeof value === 'string') {
    return redactString(value);
  }
  if (typeof value === 'bigint') {
    return String(value);
  }
  if (typeof value === 'symbol' || typeof value === 'function') {
    return '[Uncloneable Object]';
  }
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (activeAncestors.has(value)) {
    return '[Circular]';
  }
  if (memo.has(value)) {
    return memo.get(value);
  }
  if (value instanceof Date) {
    return Number.isFinite(value.getTime()) ? value.toISOString() : 'Invalid Date';
  }
  if (value instanceof URLSearchParams) {
    return redactString(`?${value.toString()}`).slice(1);
  }
  if (value instanceof RegExp || value instanceof URL) {
    return redactString(value.toString());
  }
  if (isErrorLike(value)) {
    return sanitizeErrorValue(value, activeAncestors, memo);
  }

  activeAncestors.add(value);
  try {
    if (Array.isArray(value)) {
      const sanitizedArray = value.map((item) => sanitizeValue(item, activeAncestors, memo));
      memo.set(value, sanitizedArray);
      return sanitizedArray;
    }
    if (value instanceof Set) {
      const sanitizedSet = Array.from(value, (item) => sanitizeValue(item, activeAncestors, memo));
      memo.set(value, sanitizedSet);
      return sanitizedSet;
    }
    if (value instanceof Map) {
      const sanitizedMap: Record<string, unknown> = {};
      for (const [entryKey, entryVal] of value.entries()) {
        const keyStr = redactString(String(entryKey));
        sanitizedMap[keyStr] = SENSITIVE_KEYS.has(keyStr.toLowerCase())
          ? '[REDACTED]'
          : sanitizeValue(entryVal, activeAncestors, memo);
      }
      memo.set(value, sanitizedMap);
      return sanitizedMap;
    }

    const record: Record<string, unknown> = {};
    for (const [key, entryVal] of Object.entries(value)) {
      if (SENSITIVE_KEYS.has(key.toLowerCase())) {
        record[key] = '[REDACTED]';
      } else {
        record[key] = sanitizeValue(entryVal, activeAncestors, memo);
      }
    }
    memo.set(value, record);
    return record;
  } finally {
    activeAncestors.delete(value);
  }
}

export function addLogListener(listener: LogListener) {
  listeners.push(listener);
}

function sanitizeLogData(data: unknown): unknown {
  if (data === undefined || data === null) {
    return data;
  }
  try {
    return sanitizeValue(data, new WeakSet<object>(), new WeakMap<object, unknown>());
  } catch { // eslint-disable-line no-restricted-syntax -- logger cannot recurse into logger.error
    if (!isProductionEnv()) {
      // eslint-disable-next-line no-restricted-syntax -- logger owns native console.error sink
      console.error('Failed to stringify log data');
    }
    return '[Uncloneable Object]';
  }
}

function createLog(level: LogLevel, message: string, data?: unknown) {
  const isWorker = typeof document === 'undefined';
  const safeMessage = redactString(message);
  // Sanitize and redact data to avoid DataCloneError and prevent token persistence
  const safeData = sanitizeLogData(data);

  const logEntry: LogEntry = {
    id: crypto.randomUUID(),
    /* eslint-disable-next-line no-restricted-syntax */
    timestamp: Date.now(),
    level,
    message: safeMessage,
    source: isWorker ? 'worker' : 'main',
    data: safeData,
  };

  if (isWorker) {
    postMessage({ type: 'WORKER_LOG', payload: logEntry });
  } else {
    listeners.forEach((l) => l(logEntry));
  }

  // Preserve native console logging in non-production environments only
  if (!isProductionEnv()) {
    const consoleArg = safeData !== undefined ? safeData : '';
    if (level === 'error') {
      // eslint-disable-next-line no-restricted-syntax -- logger owns native console.error sink
      console.error(`[${logEntry.source}]`, safeMessage, consoleArg);
    } else if (level === 'warn') {
      // eslint-disable-next-line no-restricted-syntax -- logger owns native console.warn sink
      console.warn(`[${logEntry.source}]`, safeMessage, consoleArg);
    } else {
      // eslint-disable-next-line no-restricted-syntax -- logger owns native console.info sink
      console.info(`[${logEntry.source}]`, safeMessage, consoleArg);
    }
  }
}

export const logger = {
  info: (message: string, data?: unknown) => createLog('info', message, data),
  warn: (message: string, data?: unknown) => createLog('warn', message, data),
  error: (message: string, data?: unknown) => createLog('error', message, data),
  devWarn: (message: string, data?: unknown) => {
    if (isProductionEnv()) {
      return;
    }
    const source = typeof document === 'undefined' ? 'worker' : 'main';
    const safeMessage = redactString(message);
    const safeData = sanitizeLogData(data);
    const consoleArg = safeData !== undefined ? safeData : '';
    // eslint-disable-next-line no-restricted-syntax -- logger.devWarn owns dev-only native console.warn sink
    console.warn(`[${source}]`, safeMessage, consoleArg);
  },
};
