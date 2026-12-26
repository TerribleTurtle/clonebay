import { ALL_ESI_SCOPES } from '../config/scopePacks';
import type { CharacterConfig, CharacterStatus, StatusLight } from '../schemas/storage';
import { formatDuration, MS_PER_DAY, MS_PER_HOUR } from './formatters';
import { mockFleet } from './mockFleet';
import { DEMO_PILOT_ROLES, DEMO_PROFILES } from './previewFleetData';
import {
  DEFAULT_WALLET_MIN_THRESHOLD,
  DEFAULT_WALLET_YELLOW_THRESHOLD,
} from './thresholds/core';
import { calculateWalletStatus } from './thresholds/wallet';

export { DEMO_PILOT_ROLES };

export interface PreviewFleetSnapshot {
  readonly characters: Record<string, CharacterStatus>;
  readonly configs: Record<string, CharacterConfig>;
  readonly lastPolled: number;
}

const DEFAULT_VISIBILITY = {
  trackSkills: true,
  trackPi: true,
  trackIndy: true,
  trackMail: true,
  trackWar: true,
} as const;

const UNALLOCATED_SP_DEMO = 150_000;
const MAX_CLONES_DEMO = 10;
const BASE_JOB_ID = 412_345_678;
const BASE_PLANET_ID = 40_176_817;
const MANUFACTURING_ACTIVITY_ID = 1;
const RESEARCH_ACTIVITY_ID = 4;
const RESEARCH_PILOT_INDEX = 3;
const MS_PER_MINUTE = 60_000;

export function buildPreviewFleetSnapshot(nowMs: number): PreviewFleetSnapshot {
  const characters: Record<string, CharacterStatus> = {};
  const configs: Record<string, CharacterConfig> = {};

  mockFleet.forEach((pilot, index) => {
    const profile = DEMO_PROFILES[pilot.characterId]!;
    const skillFinishAt =
      profile.activeSkillHours !== null ? nowMs + profile.activeSkillHours * MS_PER_HOUR : undefined;
    const queueFinishAt =
      profile.queueDays > 0 ? nowMs + profile.queueDays * MS_PER_DAY : undefined;
    const piExpiresAt = nowMs + profile.piOffsetHours * MS_PER_HOUR;
    const indyEndAt = nowMs + profile.indyOffsetHours * MS_PER_HOUR;
    const walletStatus = calculateWalletStatus(
      pilot.isk,
      DEFAULT_WALLET_MIN_THRESHOLD,
      DEFAULT_WALLET_YELLOW_THRESHOLD
    );
    const skillStatus: StatusLight = profile.activeSkillHours === null ? 'Red' : 'Green';
    const queueLines =
      profile.activeSkillHours === null
        ? ['Skill Queue is Empty']
        : [profile.activeSkill, `Total Queue: ${formatDuration(profile.queueDays * MS_PER_DAY)}`];

    characters[pilot.characterId] = {
      name: pilot.characterName,
      authExpired: false,
      grantedScopes: [...ALL_ESI_SCOPES],
      ...(skillFinishAt !== undefined ? { activeSkillFinishAt: skillFinishAt } : {}),
      ...(queueFinishAt !== undefined ? { queueFinishAt } : {}),
      piTimers: [
        {
          planetId: BASE_PLANET_ID + index,
          planetName: profile.piPlanetName,
          systemName: profile.piSystemName,
          planetType: profile.piPlanetType,
          expiresAt: piExpiresAt,
          status: profile.piStatus,
        },
      ],
      indyTimers: [
        {
          jobId: BASE_JOB_ID + index,
          activityId: index === RESEARCH_PILOT_INDEX ? RESEARCH_ACTIVITY_ID : MANUFACTURING_ACTIVITY_ID,
          blueprintName: profile.indyBlueprint,
          locationName: 'Jita IV - Moon 4',
          runs: profile.indyRuns,
          endAt: indyEndAt,
          jobStatus: 'active',
          status: profile.indyStatus,
        },
      ],
      isk: pilot.isk,
      totalSp: pilot.totalSp,
      unallocatedSp: UNALLOCATED_SP_DEMO,
      maxClones: MAX_CLONES_DEMO,
      locationId: pilot.location.solar_system_id,
      locationName: profile.locationName,
      location: pilot.location,
      ship: pilot.ship,
      shipTypeName: profile.shipTypeName,
      clones: pilot.clones,
      fatigue: profile.fatigueMinutes
        ? {
            jump_fatigue_expire_date: new Date(
              nowMs + profile.fatigueMinutes * MS_PER_MINUTE
            ).toISOString(),
          }
        : pilot.fatigue,
      transactions: { count: pilot.transactions.length },
      mail: pilot.mail,
      contracts: { count: pilot.contracts.length },
      marketOrders: { count: pilot.marketOrders.length },
      skillsContext: {
        activeSkill: profile.activeSkill,
        timeRemaining: profile.activeSkillHours ? profile.activeSkillHours * MS_PER_HOUR : 0,
        queue: queueLines,
        ...(skillFinishAt !== undefined ? { activeSkillFinishAt: skillFinishAt } : {}),
        ...(queueFinishAt !== undefined ? { queueFinishAt } : {}),
      },
      spContext: {
        current: pilot.totalSp,
        unallocated: UNALLOCATED_SP_DEMO,
        ratePerHour: profile.spRatePerHour,
      },
      piContext: {
        alerts: [
          profile.piStatus === 'Red'
            ? `${profile.piSystemName} - ${profile.piPlanetName} (${profile.piPlanetType}): Extraction Program Finished`
            : `${profile.piSystemName} - ${profile.piPlanetName}: ${formatDuration(Math.max(0, piExpiresAt - nowMs))}`,
        ],
      },
      indyContext: {
        alerts: [profile.indyAlert ?? '1 / 1 Manufacturing Jobs Active'],
      },
      clonesContext: [
        {
          locationName: 'Jita IV - Moon 4',
          implants: ['Ocular Filter - Standard', 'Memory Augmentation - Standard'],
        },
      ],
      mailContext: { unreadSubjects: [] },
      warContext: { alerts: profile.warAlert ? [profile.warAlert] : [] },
      skills: skillStatus,
      industry: profile.indyStatus,
      pi: profile.piStatus,
      walletStatus,
      mailStatus: 'Green',
      cloneStatus: 'Green',
      locationStatus: 'Green',
      structureStatus: 'Offline',
      warStatus: profile.warStatus,
    };

    configs[pilot.characterId] = {
      visibility: { ...DEFAULT_VISIBILITY },
      overrides: {},
      roleTag: profile.roleTag,
      note: profile.note,
    };
  });

  return { characters, configs, lastPolled: nowMs };
}
