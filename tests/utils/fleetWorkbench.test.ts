import { describe, expect, it } from 'vitest';
import type { CharacterStatus } from '../../src/schemas/storage';
import { DEFAULT_OFFLINE_STATUS } from '../../src/store/slices/types';
import { summarizeFleet } from '../../src/utils/fleetSummary';
import {
  buildIndustrySkillRows,
  buildPiColonyRows,
  calculateFleetTotalSp,
} from '../../src/utils/fleetWorkbench';
import { MS_PER_HOUR } from '../../src/utils/formatters';
import {
  DEFAULT_WALLET_MIN_THRESHOLD,
  DEFAULT_WALLET_YELLOW_THRESHOLD,
} from '../../src/utils/thresholds';

const BASE_NOW = 1_780_000_000_000;

function makePilot(overrides: Partial<CharacterStatus>): CharacterStatus {
  return {
    ...DEFAULT_OFFLINE_STATUS,
    skills: 'Green',
    industry: 'Green',
    pi: 'Green',
    walletStatus: 'Green',
    mailStatus: 'Green',
    cloneStatus: 'Green',
    locationStatus: 'Green',
    structureStatus: 'Green',
    warStatus: 'Green',
    isk: 1_500_000_000,
    totalSp: 40_000_000,
    ...overrides,
  };
}

describe('fleetWorkbench selectors', () => {
  it('builds PI colony rows and KPI counts including exact-zero boundary', () => {
    const characters: Record<string, CharacterStatus> = {
      '1': makePilot({
        name: 'PI Main',
        pi: 'Red',
        piTimers: [
          {
            planetId: 1,
            planetName: 'Sasta I',
            systemName: 'Sasta',
            planetType: 'temperate',
            expiresAt: BASE_NOW,
            status: 'Red',
          },
          {
            planetId: 2,
            planetName: 'Sasta II',
            systemName: 'Sasta',
            planetType: 'barren',
            expiresAt: BASE_NOW + 2 * MS_PER_HOUR,
            status: 'Yellow',
          },
          {
            planetId: 3,
            planetName: 'Sasta III',
            systemName: 'Sasta',
            planetType: 'gas',
            expiresAt: BASE_NOW + 16 * MS_PER_HOUR,
            status: 'Green',
          },
          {
            planetId: 4,
            planetName: 'Sasta IV',
            systemName: 'Sasta',
            planetType: 'lava',
            expiresAt: BASE_NOW + 30 * MS_PER_HOUR,
            status: 'Green',
          },
        ],
      }),
    };
    const { pilots } = summarizeFleet(
      characters,
      {},
      DEFAULT_WALLET_MIN_THRESHOLD,
      DEFAULT_WALLET_YELLOW_THRESHOLD
    );
    const pi = buildPiColonyRows(pilots, characters, {}, BASE_NOW);

    expect(pi.totals).toEqual({
      total: 4,
      expired: 1,
      under4h: 1,
      under24h: 1,
      healthy: 1,
    });
    expect(pi.rows[0]?.bucket).toBe('expired');
    expect(pi.rows[0]?.status).toBe('Red');
    expect(pi.rows[0]?.depletionPct).toBe(0);
    expect(pi.rows[3]?.bucket).toBe('healthy');
    expect(pi.rows[3]?.depletionPct).toBe(100);
  });

  it('uses pinId for unique dual-extractor row IDs and preserves factory-only colonies without false expired status', () => {
    const characters: Record<string, CharacterStatus> = {
      '1': makePilot({
        name: 'Dual PI',
        pi: 'Yellow',
        piTimers: [
          {
            planetId: 40000001,
            pinId: 101,
            planetName: 'Jita I',
            systemName: 'Jita',
            planetType: 'temperate',
            expiresAt: BASE_NOW + 30 * MS_PER_HOUR,
            status: 'Green',
          },
          {
            planetId: 40000001,
            pinId: 102,
            planetName: 'Jita I',
            systemName: 'Jita',
            planetType: 'temperate',
            expiresAt: BASE_NOW + 20 * MS_PER_HOUR,
            status: 'Red', // e.g., storage full on planet
          },
          {
            planetId: 40000002,
            pinId: 201,
            planetName: 'Jita II',
            systemName: 'Jita',
            planetType: 'barren',
            expiresAt: null,
            status: 'Green', // healthy factory colony
          },
        ],
      }),
    };
    const { pilots } = summarizeFleet(
      characters,
      {},
      DEFAULT_WALLET_MIN_THRESHOLD,
      DEFAULT_WALLET_YELLOW_THRESHOLD
    );
    const pi = buildPiColonyRows(pilots, characters, {}, BASE_NOW);

    expect(pi.rows.map((r) => r.id)).toEqual(
      expect.arrayContaining(['1:pi:40000001:101', '1:pi:40000001:102', '1:pi:40000002:201'])
    );
    expect(new Set(pi.rows.map((r) => r.id)).size).toBe(3);

    const storageFullRow = pi.rows.find((r) => r.id === '1:pi:40000001:102');
    expect(storageFullRow?.status).toBe('Red');
    expect(storageFullRow?.bucket).toBe('expired');

    const factoryRow = pi.rows.find((r) => r.id === '1:pi:40000002:201');
    expect(factoryRow?.status).toBe('Green');
    expect(factoryRow?.bucket).toBe('healthy');

    // Urgent Red rows must sort ahead of healthy extractors, and healthy factory-only rows must sort last
    expect(pi.rows.map((r) => r.id)).toEqual([
      '1:pi:40000001:102',
      '1:pi:40000001:101',
      '1:pi:40000002:201',
    ]);
    expect(pi.totals).toEqual({
      total: 3,
      expired: 1,
      under4h: 0,
      under24h: 0,
      healthy: 2,
    });
  });

  it('buckets broken Red colonies (>24h extractor with full storage/unrouted output) as urgent, never healthy, and sorts healthy factories behind expired extractors', () => {
    const characters: Record<string, CharacterStatus> = {
      '1': makePilot({
        name: 'Factory & Extractor Pilot',
        pi: 'Red',
        piTimers: [
          {
            planetId: 40000010,
            pinId: 1,
            planetName: 'Jita Factory',
            systemName: 'Jita',
            expiresAt: null,
            status: 'Green',
          },
          {
            planetId: 40000011,
            pinId: 2,
            planetName: 'Jita Full Storage',
            systemName: 'Jita',
            expiresAt: BASE_NOW + 48 * MS_PER_HOUR,
            status: 'Red',
          },
          {
            planetId: 40000012,
            pinId: 3,
            planetName: 'Jita Expired',
            systemName: 'Jita',
            expiresAt: BASE_NOW - MS_PER_HOUR,
            status: 'Red',
          },
        ],
      }),
    };
    const { pilots } = summarizeFleet(
      characters,
      {},
      DEFAULT_WALLET_MIN_THRESHOLD,
      DEFAULT_WALLET_YELLOW_THRESHOLD
    );
    const pi = buildPiColonyRows(pilots, characters, {}, BASE_NOW);

    expect(pi.totals).toEqual({
      total: 3,
      expired: 2,
      under4h: 0,
      under24h: 0,
      healthy: 1,
    });
    expect(pi.rows.map((r) => r.planetName)).toEqual([
      'Jita Expired',
      'Jita Full Storage',
      'Jita Factory',
    ]);
  });

  it('builds industry jobs, idle slot alerts, skill queue rows, and total SP', () => {
    const characters: Record<string, CharacterStatus> = {
      '1': makePilot({
        name: 'Indy Alt',
        totalSp: 48_200_000,
        industry: 'Red',
        indyContext: { alerts: ['Empty Slot'] },
        indyTimers: [
          {
            jobId: 1,
            activityId: 1,
            blueprintName: 'Rifter Blueprint',
            locationName: 'Jita IV - Moon 4',
            runs: 10,
            endAt: BASE_NOW,
            jobStatus: 'active',
            status: 'Green',
          },
        ],
        spContext: { current: 48_200_000, unallocated: 120_000, ratePerHour: 2400 },
        skillsContext: {
          activeSkill: 'Drones IV',
          timeRemaining: 12 * MS_PER_HOUR,
          queue: ['Drones IV', 'Total Queue: 4d 2h'],
          activeSkillFinishAt: BASE_NOW + 12 * MS_PER_HOUR,
          queueFinishAt: BASE_NOW + 98 * MS_PER_HOUR,
        },
      }),
      '2': makePilot({
        name: 'Paused Alt',
        totalSp: 14_800_000,
        skills: 'Red',
        skillsContext: {
          activeSkill: 'None',
          timeRemaining: 0,
          queue: ['Skill Queue is Empty'],
        },
        spContext: { current: 14_800_000, unallocated: 0, ratePerHour: 0 },
      }),
    };

    const { pilots } = summarizeFleet(
      characters,
      {},
      DEFAULT_WALLET_MIN_THRESHOLD,
      DEFAULT_WALLET_YELLOW_THRESHOLD
    );
    const board = buildIndustrySkillRows(pilots, characters, {}, BASE_NOW);

    expect(board.jobs).toHaveLength(1);
    expect(board.jobs[0]?.status).toBe('Red');
    expect(board.jobs[0]?.activityName).toBe('Manufacturing');
    expect(board.idleSlotAlerts).toHaveLength(1);
    expect(board.idleSlotAlerts[0]?.characterId).toBe('1');
    expect(board.skillQueues).toHaveLength(2);
    expect(board.totals.readyOrDueJobs).toBe(1);
    expect(board.totals.idleSlotPilots).toBe(1);
    expect(board.totals.pausedQueues).toBe(1);
    expect(board.totals.totalSpPerHour).toBe(2400);
    expect(calculateFleetTotalSp(characters)).toBe(63_000_000);
  });
});
