import { create } from 'zustand';

import { LogEntry, addLogListener } from '../utils/logger';

 
const MAX_LOGS = 100;

function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesAnyPattern(text: string, patterns: readonly RegExp[]): boolean {
  return patterns.some((pattern) => pattern.test(text));
}

function valueReferencesCharacter(
  value: unknown,
  patterns: readonly RegExp[],
  seen: WeakSet<object>
): boolean {
  if (typeof value === 'string') {
    return matchesAnyPattern(value, patterns);
  }
  if (typeof value === 'number') {
    return matchesAnyPattern(String(value), patterns);
  }
  if (value === null || typeof value !== 'object') {
    return false;
  }
  if (seen.has(value)) {
    return false;
  }
  seen.add(value);
  if (Array.isArray(value)) {
    return value.some((item) => valueReferencesCharacter(item, patterns, seen));
  }
  return Object.entries(value).some(
    ([key, item]) =>
      matchesAnyPattern(key, patterns) || valueReferencesCharacter(item, patterns, seen)
  );
}

interface LogStore {
  logs: LogEntry[];
  addLog: (log: LogEntry) => void;
  scrubCharacterLogs: (characterId: string, characterName?: string) => void;
  clearLogs: () => void;
}

export const useLogStore = create<LogStore>()(
  (set) => ({
    logs: [],
    addLog: (log) =>
      set((state) => {
        const newLogs = [log, ...state.logs];
        if (newLogs.length > MAX_LOGS) {
          newLogs.pop();
        }
        return { logs: newLogs };
      }),
    scrubCharacterLogs: (characterId, characterName) =>
      set((state) => {
        const patterns: RegExp[] = [];
        if (characterId) {
          patterns.push(
            new RegExp(`(?<![0-9A-Za-z-])${escapeRegExp(characterId)}(?![0-9A-Za-z-])`)
          );
        }
        const trimmedName = characterName?.trim();
        if (trimmedName) {
          patterns.push(
            new RegExp(`(?<![0-9A-Za-z])${escapeRegExp(trimmedName)}(?![0-9A-Za-z])`, 'i')
          );
        }
        if (patterns.length === 0) {
          return state;
        }
        const filtered = state.logs.filter(
          (entry) =>
            !matchesAnyPattern(entry.message, patterns) &&
            !valueReferencesCharacter(entry.data, patterns, new WeakSet<object>())
        );
        return filtered.length === state.logs.length ? state : { logs: filtered };
      }),
    clearLogs: () => set({ logs: [] }),
  })
);

addLogListener(useLogStore.getState().addLog);
