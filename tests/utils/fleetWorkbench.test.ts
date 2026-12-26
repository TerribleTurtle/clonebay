import { describe, it, expect } from 'vitest';
import { DEFAULT_OFFLINE_STATUS } from '../../src/store/slices/types';
import type { CharacterConfig, CharacterStatus } from '../../src/schemas/storage';
import { summarizeFleet } from '../../src/utils/fleetSummary';
import {
  buildActionQueue,
  buildIndustrySkillRows,
  buildPiColonyRows,
  buildTimelineEvents,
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
  it('buckets action queue items accurately including exact-zero boundary', () => {
    const characters: Record<string, CharacterStatus> = {
      '1': makePilot({
        name: 'Zero Boundary',
        pi: 'Red',
        piTimers: [
          {
            planetId: 40176817,
            planetName: 'Sasta III',
            systemName: 'Sasta',
            planetType: 'temperate',
            expiresAt: BASE_NOW, // Exact zero boundary => Due Now
            status: 'Red',
          },
        ],
        industry: 'Red',
        indyContext: { alerts: ['Empty Slot'] },
      }),
      '2': makePilot({
        name: 'Under Four',
        pi: 'Yellow',
        piTimers: [
          {
            planetId: 40176818,
            planetName: 'Sasta IV',
            systemName: 'Sasta',
            expiresAt: BASE_NOW + 3 * MS_PER_HOUR,
            status: 'Yellow',
          },
        ],
      }),
      '3': makePilot({
        name: 'Under Twenty Four',
        industry: 'Green',
        indyTimers: [
          {
            jobId: 101,
            activityId: 1,
            blueprintName: 'Rifter Blueprint',
            locationName: 'Jita IV - Moon 4',
            runs: 10,
            endAt: BASE_NOW + 18 * MS_PER_HOUR,
            jobStatus: 'active',
            status: 'Green',
          },
        ],
      }),
      '4': makePilot({
        name: 'All Nominal',
        shipTypeName: 'Hulk',
        locationName: 'Dodixie',
        activeSkillFinishAt: BASE_NOW + 48 * MS_PER_HOUR,
        skillsContext: {
          activeSkill: 'Exhumers V',
          timeRemaining: 48 * MS_PER_HOUR,
          queue: ['Exhumers V'],
          activeSkillFinishAt: BASE_NOW + 48 * MS_PER_HOUR,
          queueFinishAt: BASE_NOW + 96 * MS_PER_HOUR,
        },
      }),
    };

    const configs: Record<string, CharacterConfig> = {
      '1': {
        visibility: { trackSkills: true, trackPi: true, trackIndy: true, trackMail: true, trackWar: true },
        overrides: {},
        roleTag: 'PI / Indy',
      },
    };

    const { pilots } = summarizeFleet(
      characters,
      configs,
      DEFAULT_WALLET_MIN_THRESHOLD,
      DEFAULT_WALLET_YELLOW_THRESHOLD
    );
    const queue = buildActionQueue(pilots, characters, configs, BASE_NOW);

    expect(queue.dueNow.map((item) => item.domain)).toEqual(expect.arrayContaining(['PI', 'INDY']));
    expect(queue.dueNow.find((item) => item.domain === 'PI')?.roleTag).toBe('PI / Indy');
    expect(queue.under4h).toHaveLength(1);
    expect(queue.under4h[0]?.characterId).toBe('2');
    expect(queue.under24h).toHaveLength(1);
    expect(queue.under24h[0]?.characterId).toBe('3');
    expect(queue.later).toHaveLength(1);
    expect(queue.later[0]?.characterId).toBe('4');
  });

  it('respects visibility flags in action queue and timeline', () => {
    const characters: Record<string, CharacterStatus> = {
      '1': makePilot({
        name: 'Muted PI',
        pi: 'Red',
        piTimers: [
          {
            planetId: 40176817,
            planetName: 'Sasta III',
            systemName: 'Sasta',
            expiresAt: BASE_NOW - MS_PER_HOUR,
            status: 'Red',
          },
        ],
      }),
    };
    const configs: Record<string, CharacterConfig> = {
      '1': {
        visibility: { trackSkills: true, trackPi: false, trackIndy: true, trackMail: true, trackWar: true },
        overrides: {},
      },
    };
    const { pilots } = summarizeFleet(
      characters,
      configs,
      DEFAULT_WALLET_MIN_THRESHOLD,
      DEFAULT_WALLET_YELLOW_THRESHOLD
    );
    const queue = buildActionQueue(pilots, characters, configs, BASE_NOW);
    const timeline = buildTimelineEvents(pilots, characters, configs, BASE_NOW, 24);

    expect(queue.dueNow).toHaveLength(0);
    expect(queue.later).toHaveLength(1);
    expect(timeline.events).toHaveLength(0);
  });

  it('routes yellow-only skill/PI warnings with >24h timers into under24h instead of Nominal Fleet', () => {
    const characters: Record<string, CharacterStatus> = {
      '1': makePilot({
        name: 'Yellow Skill Alt',
        skills: 'Yellow',
        activeSkillFinishAt: BASE_NOW + 30 * MS_PER_HOUR,
        queueFinishAt: BASE_NOW + 50 * MS_PER_HOUR,
        skillsContext: {
          activeSkill: 'Cruiser V',
          timeRemaining: 30 * MS_PER_HOUR,
          queue: ['Cruiser V'],
          activeSkillFinishAt: BASE_NOW + 30 * MS_PER_HOUR,
          queueFinishAt: BASE_NOW + 50 * MS_PER_HOUR,
        },
      }),
    };
    const { pilots } = summarizeFleet(
      characters,
      {},
      DEFAULT_WALLET_MIN_THRESHOLD,
      DEFAULT_WALLET_YELLOW_THRESHOLD
    );
    const queue = buildActionQueue(pilots, characters, {}, BASE_NOW);

    expect(queue.under24h).toHaveLength(1);
    expect(queue.under24h[0]?.domain).toBe('SKILL');
    expect(queue.later).toHaveLength(0);
  });

  it('builds 24h and 72h timeline coordinates with exact-zero overdue handling', () => {
    const characters: Record<string, CharacterStatus> = {
      '1': makePilot({
        name: 'Pilot A',
        pi: 'Red',
        piTimers: [
          {
            planetId: 1,
            planetName: 'Sasta III',
            systemName: 'Sasta',
            expiresAt: BASE_NOW, // exact zero => overdue at 0%
            status: 'Red',
          },
        ],
        indyTimers: [
          {
            jobId: 10,
            activityId: 1,
            blueprintName: 'Rifter Blueprint',
            runs: 5,
            endAt: BASE_NOW + 12 * MS_PER_HOUR, // 50% of 24h window
            jobStatus: 'active',
            status: 'Green',
          },
        ],
        activeSkillFinishAt: BASE_NOW + 48 * MS_PER_HOUR, // outside 24h, inside 72h
        skillsContext: {
          activeSkill: 'Drones IV',
          timeRemaining: 48 * MS_PER_HOUR,
          queue: ['Drones IV'],
          activeSkillFinishAt: BASE_NOW + 48 * MS_PER_HOUR,
        },
      }),
    };
    const { pilots } = summarizeFleet(
      characters,
      {},
      DEFAULT_WALLET_MIN_THRESHOLD,
      DEFAULT_WALLET_YELLOW_THRESHOLD
    );

    const view24 = buildTimelineEvents(pilots, characters, {}, BASE_NOW, 24);
    expect(view24.overdueCount).toBe(1);
    expect(view24.beyondWindowCount).toBe(1);
    expect(view24.events).toHaveLength(2);
    expect(view24.events[0]?.isOverdue).toBe(true);
    expect(view24.events[0]?.positionPct).toBe(0);
    expect(view24.events[1]?.isOverdue).toBe(false);
    expect(view24.events[1]?.positionPct).toBeCloseTo(50, 2);

    const view72 = buildTimelineEvents(pilots, characters, {}, BASE_NOW, 72);
    expect(view72.beyondWindowCount).toBe(0);
    expect(view72.events).toHaveLength(3);
    expect(view72.events[2]?.positionPct).toBeCloseTo((48 / 72) * 100, 2);
  });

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
            expiresAt: BASE_NOW, // exact zero => expired
            status: 'Red',
          },
          {
            planetId: 2,
            planetName: 'Sasta II',
            systemName: 'Sasta',
            planetType: 'barren',
            expiresAt: BASE_NOW + 2 * MS_PER_HOUR, // <4h
            status: 'Yellow',
          },
          {
            planetId: 3,
            planetName: 'Sasta III',
            systemName: 'Sasta',
            planetType: 'gas',
            expiresAt: BASE_NOW + 16 * MS_PER_HOUR, // <24h
            status: 'Green',
          },
          {
            planetId: 4,
            planetName: 'Sasta IV',
            systemName: 'Sasta',
            planetType: 'lava',
            expiresAt: BASE_NOW + 30 * MS_PER_HOUR, // healthy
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
            endAt: BASE_NOW, // exact zero => Red ready/due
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
