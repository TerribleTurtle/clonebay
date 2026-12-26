import { describe, it, expect, beforeEach } from 'vitest';
import {
  CharacterConfigSchema,
  PILOT_NOTE_MAX_LENGTH,
  ROLE_TAG_MAX_LENGTH,
} from '../../src/schemas/storage';
import { useCharacterConfigStore } from '../../src/store/useCharacterConfigStore';

describe('useCharacterConfigStore', () => {
  beforeEach(() => {
    useCharacterConfigStore.setState({ configs: {} });
  });

  it('initializes with an empty config', () => {
    expect(useCharacterConfigStore.getState().configs).toEqual({});
  });

  it('sets visibility with default fallback', () => {
    useCharacterConfigStore.getState().setVisibility('123', 'trackPi', false);

    const config = useCharacterConfigStore.getState().configs['123'];
    expect(config).toBeDefined();
    expect(config!.visibility.trackPi).toBe(false);
    expect(config!.visibility.trackSkills).toBe(true); // Default
  });

  it('sets and clears overrides', () => {
    useCharacterConfigStore.getState().setOverride('123', 'walletRed', 5000);
    let config = useCharacterConfigStore.getState().configs['123'];
    expect(config!.overrides.walletRed).toBe(5000);

    useCharacterConfigStore.getState().clearOverride('123', 'walletRed');
    config = useCharacterConfigStore.getState().configs['123'];
    expect(config!.overrides.walletRed).toBeUndefined();
  });

  it('sets, clamps, and clears pilot roleTag while staying schema-valid', () => {
    useCharacterConfigStore.getState().setRoleTag('123', '  PI / Indy  ');
    let config = useCharacterConfigStore.getState().configs['123'];
    expect(config?.roleTag).toBe('PI / Indy');
    expect(CharacterConfigSchema.safeParse(config).success).toBe(true);

    const overlyLong = 'X'.repeat(ROLE_TAG_MAX_LENGTH + 10);
    useCharacterConfigStore.getState().setRoleTag('123', overlyLong);
    config = useCharacterConfigStore.getState().configs['123'];
    expect(config?.roleTag).toHaveLength(ROLE_TAG_MAX_LENGTH);
    expect(CharacterConfigSchema.safeParse(config).success).toBe(true);

    useCharacterConfigStore.getState().setRoleTag('123', '   ');
    config = useCharacterConfigStore.getState().configs['123'];
    expect(config?.roleTag).toBeUndefined();
    expect('roleTag' in (config ?? {})).toBe(false);
    expect(CharacterConfigSchema.safeParse(config).success).toBe(true);
  });

  it('sets, clamps, and clears pilot note while staying schema-valid', () => {
    useCharacterConfigStore.getState().setNote('456', '  Keep Epithal docked in Sasta  ');
    let config = useCharacterConfigStore.getState().configs['456'];
    expect(config?.note).toBe('Keep Epithal docked in Sasta');
    expect(CharacterConfigSchema.safeParse(config).success).toBe(true);

    const overlyLong = 'N'.repeat(PILOT_NOTE_MAX_LENGTH + 25);
    useCharacterConfigStore.getState().setNote('456', overlyLong);
    config = useCharacterConfigStore.getState().configs['456'];
    expect(config?.note).toHaveLength(PILOT_NOTE_MAX_LENGTH);
    expect(CharacterConfigSchema.safeParse(config).success).toBe(true);

    useCharacterConfigStore.getState().setNote('456', '');
    config = useCharacterConfigStore.getState().configs['456'];
    expect(config?.note).toBeUndefined();
    expect('note' in (config ?? {})).toBe(false);
    expect(CharacterConfigSchema.safeParse(config).success).toBe(true);
  });

  it('preserves strict backward compatibility on CharacterConfigSchema', () => {
    const legacy = {
      visibility: {
        trackSkills: true,
        trackPi: true,
        trackIndy: true,
        trackMail: true,
      },
      overrides: {},
    };
    expect(CharacterConfigSchema.safeParse(legacy).success).toBe(true);

    const withTagAndNote = {
      ...legacy,
      roleTag: 'WH Scout',
      note: 'Scan Thera exits before downtime.',
    };
    expect(CharacterConfigSchema.safeParse(withTagAndNote).success).toBe(true);

    const unknownField = { ...withTagAndNote, rogue: true };
    expect(CharacterConfigSchema.safeParse(unknownField).success).toBe(false);

    const tooLongTag = { ...legacy, roleTag: 'A'.repeat(ROLE_TAG_MAX_LENGTH + 1) };
    expect(CharacterConfigSchema.safeParse(tooLongTag).success).toBe(false);

    const tooLongNote = { ...legacy, note: 'B'.repeat(PILOT_NOTE_MAX_LENGTH + 1) };
    expect(CharacterConfigSchema.safeParse(tooLongNote).success).toBe(false);
  });
});
