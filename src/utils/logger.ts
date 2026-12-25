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
  // eslint-disable-next-line no-restricted-syntax -- Next.js inlines standard NODE_ENV at build time to gate native console output
  return typeof process !== 'undefined' && process.env.NODE_ENV === 'production';
}

function redactString(input: string): string {
  return input
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]')
    .replace(/\beyJ[A-Za-z0-9_-]{4,}\.[A-Za-z0-9_-]{4,}(?:\.[A-Za-z0-9._-]*)?/g, '[REDACTED_JWT]')
    .replace(
      /(?<=[?&]|^)(access_token|refresh_token|id_token|code|code_verifier|code_challenge|oauth_state|client_secret)=([^&\s#"']+)/gi,
      '$1=[REDACTED]'
    )
    .replace(
      /("(?:access_token|refresh_token|accessToken|refreshToken|id_token|idToken|code_verifier|codeVerifier|code_challenge|codeChallenge|oauth_state|oauthState|client_secret|clientSecret|authorization|cookie|set-cookie|x-api-key|password)"\s*:\s*")([^"]*)(")/gi,
      '$1[REDACTED]$3'
    );
}

function redactClonedValue(value: unknown, seen: WeakSet<object>): unknown {
  if (typeof value === 'string') {
    return redactString(value);
  }
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (seen.has(value)) {
    return value;
  }
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => redactClonedValue(item, seen));
  }

  const record: Record<string, unknown> = {};
  for (const [key, entryVal] of Object.entries(value)) {
    if (SENSITIVE_KEYS.has(key.toLowerCase())) {
      record[key] = '[REDACTED]';
    } else {
      record[key] = redactClonedValue(entryVal, seen);
    }
  }
  return record;
}

export function addLogListener(listener: LogListener) {
  listeners.push(listener);
}

function sanitizeLogData(data: unknown): unknown {
  if (data instanceof Error) {
    return {
      name: redactString(data.name),
      message: redactString(data.message),
      stack: data.stack !== undefined ? redactString(data.stack) : undefined,
    };
  }
  if (data !== undefined && data !== null) {
    try {
      const cloned = structuredClone(data);
      return redactClonedValue(cloned, new WeakSet<object>());
    } catch { // eslint-disable-line no-restricted-syntax -- logger cannot recurse into logger.error
      if (!isProductionEnv()) {
        // eslint-disable-next-line no-restricted-syntax -- logger owns native console.error sink
        console.error('Failed to stringify log data');
      }
      return '[Uncloneable Object]';
    }
  }
  return data;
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
