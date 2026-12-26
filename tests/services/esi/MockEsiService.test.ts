import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MockEsiService } from '../../../src/services/esi/MockEsiService';
import { z } from 'zod';

vi.mock('../../../src/utils/mockFleet', () => ({
  mockFleet: [],
}));

import { mockFleet } from '../../../src/utils/mockFleet';
import type { MockCharacter } from '../../../src/utils/mockFleet/types';
import type { EsiSkillQueue } from '../../../src/schemas/esi';

const defaultMockCharacter: Omit<MockCharacter, 'characterId'> = {
  characterName: 'Test Character',
  isk: 1000000,
  totalSp: 5000000,
  location: { solar_system_id: 30000142 },
  ship: { ship_type_id: 657, ship_item_id: 123456, ship_name: 'Epithal' },
  skills: [],
  charSkills: { skills: [], total_sp: 5000000, unallocated_sp: 0 },
  industry: [],
  planets: [],
  planetLayouts: {},
  clones: { home_location: { location_id: 60003760, location_type: 'station' }, jump_clones: [] },
  fatigue: {
    jump_fatigue_expire_date: '2025-01-01T00:00:00Z',
    last_jump_date: '2025-01-01T00:00:00Z',
    last_update_date: '2025-01-01T00:00:00Z',
  },
  transactions: [],
  mail: { labels: [], total_unread_count: 0 },
  contracts: [],
  marketOrders: [],
  notifications: [],
};

describe('MockEsiService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFleet.length = 0;
  });

  it('should fail loudly when parseAsync rejects due to hallucinated mock data', async () => {
    const service = new MockEsiService();

    const badChar: MockCharacter = {
      ...defaultMockCharacter,
      characterId: 'some_char_id',
      skills: [
        {
          skill_id: 99999,
        } as unknown as EsiSkillQueue,
      ],
    };
    mockFleet.push(badChar);

    await expect(service.skills.getSkillQueue('some_char_id')).rejects.toThrow(z.ZodError);
  });

  it('should successfully parse valid mock data using parseAsync', async () => {
    const service = new MockEsiService();

    mockFleet.push({
      ...defaultMockCharacter,
      characterId: 'some_char_id',
      skills: [
        {
          skill_id: 3327,
          queue_position: 0,
          level_start_sp: 0,
          training_start_sp: 0,
          level_end_sp: 250,
          finished_level: 1,
        },
      ],
    });

    const result = await service.skills.getSkillQueue('some_char_id');
    expect(result).toBeDefined();
    expect(result!.status).toStrictEqual('Green');
    expect(result!.data).toStrictEqual([
      {
        skill_id: 3327,
        queue_position: 0,
        level_start_sp: 0,
        training_start_sp: 0,
        level_end_sp: 250,
        finished_level: 1,
      },
    ]);
  });

  it('should return null when character lacks specific mock data', async () => {
    const service = new MockEsiService();

    mockFleet.push({
      ...defaultMockCharacter,
      characterId: 'some_char_id',
      skills: undefined as unknown as EsiSkillQueue[],
    });

    const result = await service.skills.getSkillQueue('some_char_id');
    expect(result).toBeNull();
  });

  it('returns per-pilot notifications instead of leaking WarDeclared to nominal pilots', async () => {
    const service = new MockEsiService();
    mockFleet.push({
      ...defaultMockCharacter,
      characterId: 'nominal-pilot',
      notifications: [],
    });
    mockFleet.push({
      ...defaultMockCharacter,
      characterId: 'war-pilot',
      notifications: [
        {
          notification_id: 100000001,
          sender_id: 1000123,
          sender_type: 'character',
          text: 'warID: 1941',
          timestamp: new Date().toISOString(),
          type: 'WarDeclared',
          is_read: false,
        },
      ],
    });

    const nominal = await service.character.getCharacterNotifications('nominal-pilot');
    const war = await service.character.getCharacterNotifications('war-pilot');
    expect(nominal?.data).toEqual([]);
    expect(war?.data).toHaveLength(1);
    expect(war?.data?.[0]?.type).toBe('WarDeclared');
  });

  it('accepts corpId, charId, and accessToken in universe.getCorporationStructures', async () => {
    const service = new MockEsiService();
    const fn: (corpId: number, charId: string, accessToken: string) => Promise<unknown> =
      service.universe.getCorporationStructures.bind(service.universe);
    expect(service.universe.getCorporationStructures.length).toBe(3);
    await expect(fn(98000001, 'char-1', 'mock-token')).resolves.toBeNull();
  });

  it('resolves known Demo Fleet systems, ships, skills, and blueprints while returning empty for unknown IDs', async () => {
    const service = new MockEsiService();
    const unknownResult = await service.universe.resolveNames([999998, 999999]);
    expect(unknownResult).toEqual({ data: [], status: 'Green', cached: false });

    const knownResult = await service.universe.resolveNames([
      30000142, 60003760, 986665792, 689, 657, 3436, 30000142,
    ]);
    expect(knownResult).toEqual({
      data: [
        { category: 'solar_system', id: 30000142, name: 'Jita' },
        { category: 'station', id: 60003760, name: 'Jita IV - Moon 4' },
        { category: 'corporation', id: 986665792, name: 'Goonswarm Federation' },
        { category: 'inventory_type', id: 689, name: 'Rifter Blueprint' },
        { category: 'inventory_type', id: 657, name: 'Epithal' },
        { category: 'inventory_type', id: 3436, name: 'Drones' },
      ],
      status: 'Green',
      cached: false,
    });
  });

  it('preserves valid 0 ISK wallet balance instead of returning null', async () => {
    const service = new MockEsiService();
    mockFleet.push({
      ...defaultMockCharacter,
      characterId: 'zero-isk-pilot',
      isk: 0,
    });

    const result = await service.wallet.getWallet('zero-isk-pilot');
    expect(result).toEqual({ data: 0, status: 'Green', cached: false });
  });
});
