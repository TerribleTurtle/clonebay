import { create } from 'zustand';
import {
  PILOT_NOTE_MAX_LENGTH,
  ROLE_TAG_MAX_LENGTH,
  type CharacterConfig,
  type CharacterOverrides,
  type CharacterVisibility,
} from '../schemas/storage';

export type { CharacterConfig, CharacterOverrides, CharacterVisibility };

interface CharacterConfigState {
  configs: Record<string, CharacterConfig>;
  setOverride: (charId: string, key: keyof CharacterOverrides, value: number) => void;
  clearOverride: (charId: string, key: keyof CharacterOverrides) => void;
  setVisibility: (charId: string, key: keyof CharacterVisibility, value: boolean) => void;
  setRoleTag: (charId: string, value: string) => void;
  setNote: (charId: string, value: string) => void;
  deleteCharacterConfig: (charId: string) => void;
}

export const DEFAULT_CHARACTER_CONFIG: CharacterConfig = {
  visibility: {
    trackSkills: true,
    trackPi: true,
    trackIndy: true,
    trackMail: true,
    trackWar: true,
  },
  overrides: {},
};

const getDefaultConfig = (): CharacterConfig => ({
  visibility: { ...DEFAULT_CHARACTER_CONFIG.visibility },
  overrides: { ...DEFAULT_CHARACTER_CONFIG.overrides },
});



export const useCharacterConfigStore = create<CharacterConfigState>()(
  (set) => ({
    configs: {},
    setOverride: (charId, key, value) =>
      set((state) => {
        const charConfig = state.configs[charId] || getDefaultConfig();
        return {
          configs: {
            ...state.configs,
            [charId]: {
              ...charConfig,
              overrides: {
                ...charConfig.overrides,
                [key]: value,
              },
            },
          },
        };
      }),
    clearOverride: (charId, key) =>
      set((state) => {
        if (!state.configs[charId]) return state;
        const charConfig = state.configs[charId];
        const newOverrides = { ...charConfig.overrides };
        delete newOverrides[key];
        return {
          configs: {
            ...state.configs,
            [charId]: {
              ...charConfig,
              overrides: newOverrides,
            },
          },
        };
      }),
    setVisibility: (charId, key, value) =>
      set((state) => {
        const charConfig = state.configs[charId] || getDefaultConfig();
        return {
          configs: {
            ...state.configs,
            [charId]: {
              ...charConfig,
              visibility: {
                ...charConfig.visibility,
                [key]: value,
              },
            },
          },
        };
      }),
    setRoleTag: (charId, value) =>
      set((state) => {
        const charConfig = state.configs[charId] || getDefaultConfig();
        const normalized = value.trim().slice(0, ROLE_TAG_MAX_LENGTH);
        const nextConfig: CharacterConfig = { ...charConfig };
        if (normalized.length > 0) {
          nextConfig.roleTag = normalized;
        } else {
          delete nextConfig.roleTag;
        }
        return {
          configs: {
            ...state.configs,
            [charId]: nextConfig,
          },
        };
      }),
    setNote: (charId, value) =>
      set((state) => {
        const charConfig = state.configs[charId] || getDefaultConfig();
        const normalized = value.trim().slice(0, PILOT_NOTE_MAX_LENGTH);
        const nextConfig: CharacterConfig = { ...charConfig };
        if (normalized.length > 0) {
          nextConfig.note = normalized;
        } else {
          delete nextConfig.note;
        }
        return {
          configs: {
            ...state.configs,
            [charId]: nextConfig,
          },
        };
      }),
    deleteCharacterConfig: (charId) =>
      set((state) => {
        if (!(charId in state.configs)) return state;
        const nextConfigs = { ...state.configs };
        delete nextConfigs[charId];
        return { configs: nextConfigs };
      }),
  })
);
