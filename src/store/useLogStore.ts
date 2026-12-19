import { create } from 'zustand';

import { LogEntry, addLogListener } from '../utils/logger';

 
const MAX_LOGS = 100;

function valueReferencesCharacter(
  value: unknown,
  pattern: RegExp,
  seen: WeakSet<object>
): boolean {
  if (typeof value === 'string') {
    return pattern.test(value);
  }
  if (value === null || typeof value !== 'object') {
    return false;
  }
  if (seen.has(value)) {
    return false;
  }
  seen.add(value);
  if (Array.isArray(value)) {
    return value.some((item) => valueReferencesCharacter(item, pattern, seen));
  }
  return Object.values(value).some((item) => valueReferencesCharacter(item, pattern, seen));
}

interface LogStore {
  logs: LogEntry[];
  addLog: (log: LogEntry) => void;
  scrubCharacterLogs: (characterId: string) => void;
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
    scrubCharacterLogs: (characterId) =>
      set((state) => {
        if (!characterId) {
          return state;
        }
        const escaped = characterId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const pattern = new RegExp(`(?<![0-9A-Za-z-])${escaped}(?![0-9A-Za-z-])`);
        const filtered = state.logs.filter(
          (entry) =>
            !pattern.test(entry.message) &&
            !valueReferencesCharacter(entry.data, pattern, new WeakSet<object>())
        );
        return filtered.length === state.logs.length ? state : { logs: filtered };
      }),
    clearLogs: () => set({ logs: [] }),
  })
);

addLogListener(useLogStore.getState().addLog);
