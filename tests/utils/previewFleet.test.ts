import { describe, it, expect, vi } from 'vitest';
import { CharacterConfigSchema, CharacterStatusSchema } from '../../src/schemas/storage';
import { buildPreviewFleetSnapshot } from '../../src/utils/previewFleet';
import { summarizeFleet } from '../../src/utils/fleetSummary';
import {
  DEFAULT_WALLET_MIN_THRESHOLD,
  DEFAULT_WALLET_YELLOW_THRESHOLD,
} from '../../src/utils/thresholds';

const FIXED_NOW = 1_780_000_000_000;

describe('buildPreviewFleetSnapshot', () => {
  it('returns 6 schema-valid demo pilots with role tags and zero storage writes', () => {
    const localSetSpy = vi.spyOn(Storage.prototype, 'setItem');

    const snapshot = buildPreviewFleetSnapshot(FIXED_NOW);
    const charEntries = Object.entries(snapshot.characters);
    const configEntries = Object.entries(snapshot.configs);

    expect(charEntries).toHaveLength(6);
    expect(configEntries).toHaveLength(6);
    expect(snapshot.lastPolled).toBe(FIXED_NOW);

    for (const [, status] of charEntries) {
      const parsed = CharacterStatusSchema.safeParse(status);
      expect(parsed.success).toBe(true);
    }

    for (const [, config] of configEntries) {
      const parsed = CharacterConfigSchema.safeParse(config);
      expect(parsed.success).toBe(true);
      expect(config.roleTag).toBeTruthy();
    }

    expect(localSetSpy).not.toHaveBeenCalled();
    localSetSpy.mockRestore();
  });

  it('produces deterministic triage counts matching the 6-pilot demo fleet', () => {
    const first = buildPreviewFleetSnapshot(FIXED_NOW);
    const second = buildPreviewFleetSnapshot(FIXED_NOW);
    expect(first).toEqual(second);

    const { totals } = summarizeFleet(
      first.characters,
      first.configs,
      DEFAULT_WALLET_MIN_THRESHOLD,
      DEFAULT_WALLET_YELLOW_THRESHOLD
    );

    expect(totals.totalPilots).toBe(6);
    expect(totals.redPilots).toBe(2);
    expect(totals.yellowPilots).toBe(2);
    expect(totals.greenPilots).toBe(2);
  });
});
