import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { calculateTotalSp } from '../../src/utils/spMath';
import { EsiSkillQueueSchema, type EsiCharacterSkillsResponse, type EsiSkillQueue } from '../../src/schemas/esi';
import mockSkillQueueRaw from '../fixtures/mockSkillQueue.json';

const BASE_NOW = new Date('2026-06-03T12:00:00Z').getTime();
const HOUR_MS = 60 * 60 * 1000;
const mockQueue = z.array(EsiSkillQueueSchema).parse(mockSkillQueueRaw);
const baseItem = mockQueue[0]!;

describe('calculateTotalSp', () => {
  it('interpolates SP for an actively training skill', () => {
    const queue: EsiSkillQueue[] = [
      {
        ...baseItem,
        queue_position: 0,
        skill_id: 3436,
        finished_level: 2,
        level_start_sp: 250,
        training_start_sp: 250,
        level_end_sp: 1450,
        start_date: new Date(BASE_NOW - HOUR_MS).toISOString(),
        finish_date: new Date(BASE_NOW + HOUR_MS).toISOString(),
      },
    ];
    const skills: EsiCharacterSkillsResponse['skills'] = [
      { skill_id: 3436, active_skill_level: 1, trained_skill_level: 1, skillpoints_in_skill: 250 },
    ];

    // Halfway through 1200 SP -> +600 SP
    expect(calculateTotalSp(1_000_000, queue, BASE_NOW, skills)).toBe(1_000_600);
  });

  it('retains post-snapshot completed queue SP when /skills/ snapshot has not updated yet', () => {
    const queue: EsiSkillQueue[] = [
      {
        ...baseItem,
        queue_position: 0,
        skill_id: 3436,
        finished_level: 4,
        level_start_sp: 8000,
        training_start_sp: 8000,
        level_end_sp: 45255,
        start_date: new Date(BASE_NOW - 10 * HOUR_MS).toISOString(),
        finish_date: new Date(BASE_NOW - 1 * HOUR_MS).toISOString(),
      },
      {
        ...baseItem,
        queue_position: 1,
        skill_id: 3426,
        finished_level: 2,
        level_start_sp: 250,
        training_start_sp: 250,
        level_end_sp: 1450,
        start_date: new Date(BASE_NOW - 1 * HOUR_MS).toISOString(),
        finish_date: new Date(BASE_NOW + 1 * HOUR_MS).toISOString(),
      },
    ];
    const staleSkillsSnapshot: EsiCharacterSkillsResponse['skills'] = [
      { skill_id: 3436, active_skill_level: 3, trained_skill_level: 3, skillpoints_in_skill: 8000 },
      { skill_id: 3426, active_skill_level: 1, trained_skill_level: 1, skillpoints_in_skill: 250 },
    ];

    // Completed skill 3436 adds (45255 - 8000) = 37255; active skill 3426 adds 600
    expect(calculateTotalSp(1_000_000, queue, BASE_NOW, staleSkillsSnapshot)).toBe(1_000_000 + 37255 + 600);
  });

  it('does not double-count completed queue SP when /skills/ snapshot already includes the completed level', () => {
    const queue: EsiSkillQueue[] = [
      {
        ...baseItem,
        queue_position: 0,
        skill_id: 3436,
        finished_level: 4,
        level_start_sp: 8000,
        training_start_sp: 8000,
        level_end_sp: 45255,
        start_date: new Date(BASE_NOW - 10 * HOUR_MS).toISOString(),
        finish_date: new Date(BASE_NOW - 1 * HOUR_MS).toISOString(),
      },
    ];
    const freshSkillsSnapshot: EsiCharacterSkillsResponse['skills'] = [
      { skill_id: 3436, active_skill_level: 4, trained_skill_level: 4, skillpoints_in_skill: 45255 },
    ];

    expect(calculateTotalSp(1_037_255, queue, BASE_NOW, freshSkillsSnapshot)).toBe(1_037_255);
  });

  it('deduplicates multi-level queue entries for the same skill_id without double-counting', () => {
    const queue: EsiSkillQueue[] = [
      {
        ...baseItem,
        queue_position: 0,
        skill_id: 3436,
        finished_level: 1,
        level_start_sp: 0,
        training_start_sp: 0,
        level_end_sp: 250,
        start_date: new Date(BASE_NOW - 2 * HOUR_MS).toISOString(),
        finish_date: new Date(BASE_NOW - 1 * HOUR_MS).toISOString(),
      },
      {
        ...baseItem,
        queue_position: 1,
        skill_id: 3436,
        finished_level: 2,
        level_start_sp: 250,
        training_start_sp: 250,
        level_end_sp: 1450,
        start_date: new Date(BASE_NOW - 1 * HOUR_MS).toISOString(),
        finish_date: new Date(BASE_NOW + 1 * HOUR_MS).toISOString(),
      },
    ];

    // Snapshot has no entry for 3436 yet (baseline 0); max projected is 250 + 600 = 850
    expect(calculateTotalSp(500_000, queue, BASE_NOW, [])).toBe(500_850);
  });

  it('safely skips paused queue entries missing SP fields or dates', () => {
    const pausedEntry: EsiSkillQueue = {
      queue_position: 0,
      skill_id: 3436,
      finished_level: 1,
    };

    expect(calculateTotalSp(500_000, [pausedEntry], BASE_NOW, [])).toBe(500_000);
  });
});
