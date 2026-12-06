import { describe, it, expect } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useCharacterPresenter } from '../../src/hooks/useCharacterPresenter';
import { DEFAULT_OFFLINE_STATUS, type CharacterStatus } from '../../src/store/slices/types';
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
});
