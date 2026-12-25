import { describe, it, expect, beforeEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useCharacterPresenter } from '../../src/hooks/useCharacterPresenter';
import { DEFAULT_OFFLINE_STATUS, type CharacterStatus } from '../../src/store/slices/types';
import { useCharacterConfigStore } from '../../src/store/useCharacterConfigStore';
import { useSettingsStore } from '../../src/store/useSettingsStore';
import { EsiShipSchema, EsiFatigueSchema, type EsiShip, type EsiFatigue } from '../../src/schemas/esi';
import characterShipRaw from '../fixtures/character_ship.json';
import characterFatigueRaw from '../fixtures/character_fatigue.json';

const baseShip: EsiShip = EsiShipSchema.parse(characterShipRaw);
const baseFatigue: EsiFatigue = EsiFatigueSchema.parse(characterFatigueRaw);

function createMockStatus(overrides: Partial<CharacterStatus> = {}): CharacterStatus {
  return {
    ...DEFAULT_OFFLINE_STATUS,
    name: 'Test Character',
    ...overrides,
  };
}

describe('useCharacterPresenter', () => {
  const BASE_NOW = 1700000000000;
  const ONE_HOUR_MS = 3600000;

  beforeEach(() => {
    useSettingsStore.getState().resetToDefaults();
    useCharacterConfigStore.setState({ configs: {} });
  });

  it('returns null when status is undefined', () => {
    const { result } = renderHook(() => useCharacterPresenter(undefined, 'char-1'));
    expect(result.current).toBeNull();
  });

  describe('fatigue timer and context', () => {
    it('populates fatigueContext and formatted fatigueTimer when jump fatigue is active', () => {
      const expireDate = new Date(BASE_NOW + ONE_HOUR_MS).toISOString();
      const status = createMockStatus({
        fatigue: {
          ...baseFatigue,
          jump_fatigue_expire_date: expireDate,
        },
      });

      const { result } = renderHook(() => useCharacterPresenter(status, 'char-1', BASE_NOW));
      expect(result.current?.metrics.fatigueTimer).toBe('01:00:00');
      expect(result.current?.metrics.fatigueContext).toEqual({
        jumpFatigueExpireDate: expireDate,
      });
    });

    it('sets fatigueContext to undefined when fatigueTimer is "00:00:00" (expired)', () => {
      const expiredDate = new Date(BASE_NOW - 10000).toISOString();
      const status = createMockStatus({
        fatigue: {
          ...baseFatigue,
          jump_fatigue_expire_date: expiredDate,
        },
      });

      const { result } = renderHook(() => useCharacterPresenter(status, 'char-1', BASE_NOW));
      expect(result.current?.metrics.fatigueTimer).toBe('00:00:00');
      expect(result.current?.metrics.fatigueContext).toBeUndefined();
    });

    it('sets fatigueContext to undefined and fatigueTimer to "00:00:00" when fatigue is undefined', () => {
      const status = createMockStatus();

      const { result } = renderHook(() => useCharacterPresenter(status, 'char-1', BASE_NOW));
      expect(result.current?.metrics.fatigueTimer).toBe('00:00:00');
      expect(result.current?.metrics.fatigueContext).toBeUndefined();
    });
  });

  describe('shipContext typeName resolution', () => {
    it('uses status.shipTypeName when available', () => {
      const status = createMockStatus({
        ship: { ...baseShip, ship_type_id: 1233 },
        shipTypeName: 'Megathron',
      });

      const { result } = renderHook(() => useCharacterPresenter(status, 'char-1', BASE_NOW));
      expect(result.current?.metrics.shipContext).toEqual({
        shipName: baseShip.ship_name,
        typeName: 'Megathron',
      });
    });

    it('falls back to ship_type_id.toString() when shipTypeName is undefined', () => {
      const status = createMockStatus({
        ship: { ...baseShip, ship_type_id: 1233 },
      });

      const { result } = renderHook(() => useCharacterPresenter(status, 'char-1', BASE_NOW));
      expect(result.current?.metrics.shipContext).toEqual({
        shipName: baseShip.ship_name,
        typeName: '1233',
      });
    });
  });

  describe('spContext passthrough', () => {
    it('returns spContext in the returned presenter object', () => {
      const spContext = {
        current: 5000000,
        unallocated: 150000,
        ratePerHour: 1800,
      };
      const status = createMockStatus({ spContext });

      const { result } = renderHook(() => useCharacterPresenter(status, 'char-1', BASE_NOW));
      expect(result.current?.spContext).toEqual(spContext);
    });
  });

  describe('authExpired passthrough', () => {
    it('defaults authExpired to false when unset and exposes true when expired', () => {
      const { result: okResult } = renderHook(() => useCharacterPresenter(createMockStatus(), 'char-1', BASE_NOW));
      expect(okResult.current?.authExpired).toBe(false);

      const { result: expiredResult } = renderHook(() =>
        useCharacterPresenter(createMockStatus({ authExpired: true }), 'char-1', BASE_NOW)
      );
      expect(expiredResult.current?.authExpired).toBe(true);
    });
  });

  describe('main-thread wallet thresholds & telemetry passthrough', () => {
    it('evaluates wallet status from global settings thresholds and respects exact boundaries', () => {
      const { result: greenResult } = renderHook(() =>
        useCharacterPresenter(createMockStatus({ isk: 500_000_000 }), 'char-1', BASE_NOW)
      );
      expect(greenResult.current?.statuses.wallet).toBe('green');

      const { result: yellowResult } = renderHook(() =>
        useCharacterPresenter(createMockStatus({ isk: 100_000_000 }), 'char-1', BASE_NOW)
      );
      expect(yellowResult.current?.statuses.wallet).toBe('yellow');

      const { result: redResult } = renderHook(() =>
        useCharacterPresenter(createMockStatus({ isk: 99_999_999.99 }), 'char-1', BASE_NOW)
      );
      expect(redResult.current?.statuses.wallet).toBe('red');
    });

    it('applies per-character wallet overrides including partial-override inversion guards', () => {
      useCharacterConfigStore.getState().setOverride('char-1', 'walletRed', 700_000_000);

      const { result: invertedRed } = renderHook(() =>
        useCharacterPresenter(createMockStatus({ isk: 699_999_999 }), 'char-1', BASE_NOW)
      );
      expect(invertedRed.current?.statuses.wallet).toBe('red');

      const { result: invertedGreen } = renderHook(() =>
        useCharacterPresenter(createMockStatus({ isk: 700_000_000 }), 'char-1', BASE_NOW)
      );
      expect(invertedGreen.current?.statuses.wallet).toBe('green');

      useCharacterConfigStore.getState().setOverride('char-1', 'walletYellow', 1_000_000_000);
      const { result: customYellow } = renderHook(() =>
        useCharacterPresenter(createMockStatus({ isk: 800_000_000 }), 'char-1', BASE_NOW)
      );
      expect(customYellow.current?.statuses.wallet).toBe('yellow');
    });

    it('keeps wallet status offline on authExpired or unknown ISK and preserves worker Red error', () => {
      const { result: expiredWallet } = renderHook(() =>
        useCharacterPresenter(createMockStatus({ authExpired: true, isk: 10_000_000 }), 'char-1', BASE_NOW)
      );
      expect(expiredWallet.current?.statuses.wallet).toBe('offline');

      const { result: missingIsk } = renderHook(() =>
        useCharacterPresenter(createMockStatus({ walletStatus: 'Offline' }), 'char-1', BASE_NOW)
      );
      expect(missingIsk.current?.statuses.wallet).toBe('offline');

      const { result: errorWallet } = renderHook(() =>
        useCharacterPresenter(createMockStatus({ walletStatus: 'Red' }), 'char-1', BASE_NOW)
      );
      expect(errorWallet.current?.statuses.wallet).toBe('red');
    });

    it('exposes grantedScopes and countdown timers from CharacterStatus', () => {
      const status = createMockStatus({
        skills: 'Green',
        grantedScopes: ['esi-skills.read_skillqueue.v1'],
        activeSkillFinishAt: BASE_NOW + ONE_HOUR_MS,
        queueFinishAt: BASE_NOW + 48 * ONE_HOUR_MS,
        piTimers: [
          {
            planetId: 40000001,
            planetName: 'Jita IV',
            systemName: 'Jita',
            expiresAt: BASE_NOW + 2 * ONE_HOUR_MS,
            status: 'Yellow',
          },
        ],
        indyTimers: [
          {
            jobId: 101,
            activityId: 9,
            blueprintName: 'Reaction Formula',
            runs: 5,
            endAt: BASE_NOW + 3 * ONE_HOUR_MS,
            jobStatus: 'active',
            status: 'Yellow',
          },
        ],
      });

      const { result } = renderHook(() => useCharacterPresenter(status, 'char-1', BASE_NOW));
      expect(result.current?.grantedScopes).toEqual(['esi-skills.read_skillqueue.v1']);
      expect(result.current?.timers.activeSkillFinishAt).toBe(BASE_NOW + ONE_HOUR_MS);
      expect(result.current?.timers.queueFinishAt).toBe(BASE_NOW + 48 * ONE_HOUR_MS);
      expect(result.current?.timers.piTimers).toHaveLength(1);
      expect(result.current?.timers.indyTimers).toHaveLength(1);

      const offlineSkills = createMockStatus({
        skills: 'Offline',
        skillsContext: {
          activeSkill: 'Old Skill',
          timeRemaining: 1000,
          queue: ['Old Skill'],
          activeSkillFinishAt: BASE_NOW + ONE_HOUR_MS,
          queueFinishAt: BASE_NOW + 2 * ONE_HOUR_MS,
        },
      });
      const { result: offlineResult } = renderHook(() =>
        useCharacterPresenter(offlineSkills, 'char-1', BASE_NOW)
      );
      expect(offlineResult.current?.timers.activeSkillFinishAt).toBeUndefined();
      expect(offlineResult.current?.timers.queueFinishAt).toBeUndefined();
    });
  });
});
