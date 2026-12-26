import { describe, it, expect } from 'vitest';
import {
  extractUrgentAlerts,
  findNextUpExpiry,
  findSoonestTimerMs,
  getLockedOptionalPacks,
  summarizeFleet,
} from '../../src/utils/fleetSummary';
import { CORE_CHORES_SCOPES, ALL_ESI_SCOPES } from '../../src/config/scopePacks';
import { DEFAULT_OFFLINE_STATUS, type CharacterStatus } from '../../src/store/slices/types';

const makePilot = (overrides: Partial<CharacterStatus> = {}): CharacterStatus => ({
  ...DEFAULT_OFFLINE_STATUS,
  name: 'Pilot',
  skills: 'Green',
  industry: 'Green',
  pi: 'Green',
  walletStatus: 'Green',
  mailStatus: 'Green',
  cloneStatus: 'Green',
  locationStatus: 'Green',
  structureStatus: 'Green',
  warStatus: 'Green',
  isk: 1_000_000_000,
  ...overrides,
});

describe('fleetSummary', () => {
  const GLOBAL_RED = 100_000_000;
  const GLOBAL_YELLOW = 500_000_000;

  it('sorts pilots alert-first by default, with name, ISK, and timer sort options', () => {
    const characters: Record<string, CharacterStatus> = {
      '1': makePilot({ name: 'Charlie Green', isk: 5_000_000_000, activeSkillFinishAt: 1_700_009_000_000 }),
      '2': makePilot({ name: 'Bravo Yellow', pi: 'Yellow', isk: 2_000_000_000, activeSkillFinishAt: 1_700_001_000_000 }),
      '3': makePilot({ name: 'Alpha Red', skills: 'Red', isk: 50_000_000 }),
      '4': makePilot({ name: 'Delta Double Red', skills: 'Red', pi: 'Red', isk: 900_000_000, activeSkillFinishAt: 1_700_005_000_000 }),
    };

    const alertSorted = summarizeFleet(characters, {}, GLOBAL_RED, GLOBAL_YELLOW, 'alerts');
    expect(alertSorted.pilots.map((p) => p.displayName)).toEqual([
      'Alpha Red',
      'Delta Double Red',
      'Bravo Yellow',
      'Charlie Green',
    ]);
    expect(alertSorted.totals).toEqual({
      totalPilots: 4,
      redPilots: 2,
      yellowPilots: 1,
      greenPilots: 1,
      urgentCount: 2,
      totalIsk: 7_950_000_000,
    });

    const nameSorted = summarizeFleet(characters, {}, GLOBAL_RED, GLOBAL_YELLOW, 'name');
    expect(nameSorted.pilots.map((p) => p.displayName)).toEqual([
      'Alpha Red',
      'Bravo Yellow',
      'Charlie Green',
      'Delta Double Red',
    ]);

    const iskSorted = summarizeFleet(characters, {}, GLOBAL_RED, GLOBAL_YELLOW, 'isk');
    expect(iskSorted.pilots.map((p) => p.displayName)).toEqual([
      'Charlie Green',
      'Bravo Yellow',
      'Delta Double Red',
      'Alpha Red',
    ]);

    const timerSorted = summarizeFleet(characters, {}, GLOBAL_RED, GLOBAL_YELLOW, 'timer');
    expect(timerSorted.pilots.map((p) => p.displayName)).toEqual([
      'Bravo Yellow',
      'Delta Double Red',
      'Charlie Green',
      'Alpha Red',
    ]);
  });

  it('extracts inline urgent alerts ordered Red before Yellow and respects visibility flags', () => {
    const status = makePilot({
      skills: 'Red',
      skillsContext: { activeSkill: 'None', timeRemaining: 0, queue: ['Skill Queue is Empty'] },
      pi: 'Yellow',
      piContext: { alerts: ['Jita - Planet I: Extractor expiring soon'] },
      industry: 'Red',
      indyContext: { alerts: ['5 Manufacturing Slots Idle'] },
      isk: 25_000_000,
    });

    const alerts = extractUrgentAlerts(
      status,
      { trackSkills: true, trackPi: true, trackIndy: false, trackMail: true, trackWar: true },
      'Red'
    );

    expect(alerts.map((a) => `${a.domain}:${a.severity}`)).toEqual([
      'SKILL:red',
      'WALLET:red',
      'PI:yellow',
    ]);
    expect(alerts[0]?.message).toBe('Skill Queue is Empty');
  });

  it('reports locked optional scope packs only when grantedScopes is defined', () => {
    expect(getLockedOptionalPacks(undefined)).toEqual([]);
    expect(getLockedOptionalPacks(CORE_CHORES_SCOPES)).toEqual(['intel', 'corp']);
    expect(getLockedOptionalPacks(ALL_ESI_SCOPES)).toEqual([]);
  });

  it('finds soonest countdown timer and fleet Next Up expiry across pilots', () => {
    const baseNow = 1_700_000_000_000;
    const status = makePilot({
      name: 'Sora Hauler',
      activeSkillFinishAt: baseNow + 5_000_000,
      piTimers: [
        {
          planetId: 40000001,
          planetName: 'Jita I',
          systemName: 'Jita',
          expiresAt: baseNow + 2_000_000,
          status: 'Yellow',
        },
      ],
      indyTimers: [
        {
          jobId: 10,
          activityId: 1,
          blueprintName: 'Rifter Blueprint',
          runs: 5,
          endAt: baseNow + 8_000_000,
          jobStatus: 'active',
          status: 'Green',
        },
      ],
    });

    expect(findSoonestTimerMs(status)).toBe(baseNow + 2_000_000);
    expect(findSoonestTimerMs(makePilot())).toBeNull();

    const { pilots } = summarizeFleet(
      {
        sora: status,
        later: makePilot({ name: 'Omega Prime', activeSkillFinishAt: baseNow + 9_000_000 }),
      },
      {},
      GLOBAL_RED,
      GLOBAL_YELLOW
    );

    expect(findNextUpExpiry(pilots, baseNow)).toMatchObject({
      characterId: 'sora',
      displayName: 'Sora Hauler',
      domain: 'PI',
      expiresAt: baseNow + 2_000_000,
    });
  });
});
