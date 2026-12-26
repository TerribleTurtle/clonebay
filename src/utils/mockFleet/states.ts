import { z } from 'zod';
import {
  EsiPlanetLayout,
  EsiCharacterSkillsResponse,
  EsiSkillQueueSchema,
  EsiIndustryJobSchema,
  EsiPlanetSchema,
  EsiPlanetLayoutSchema,
  EsiCharacterSkillsResponseSchema,
} from '../../schemas/esi';

import mockSkillQueueRaw from '../../../tests/fixtures/mockSkillQueue.json';
import mockIndustryJobsRaw from '../../../tests/fixtures/mockIndustryJobs.json';
import mockPlanetsRaw from '../../../tests/fixtures/mockPlanets.json';
import characterSkillsRaw from '../../../tests/fixtures/character_skills.json';
import characterPlanetRaw from '../../../tests/fixtures/character_planet.json';

import {
  clone,
  shiftDate,
  nowMs,
  msPerHour,
  TWENTY_HOURS,
  FIFTEEN_HOURS,
  FIVE_HOURS,
  FOUR_HOURS,
  TWO_HOURS,
} from './constants';

const DEFAULT_GREEN_TOTAL_SP = 50_000_000;
const DEFAULT_RED_INDUSTRY_TOTAL_SP = 48_200_000;

const memoize = <T>(fn: () => T) => {
  let val: T | null = null;
  return () => {
    if (!val) val = fn();
    return val;
  };
};

// ==========================================
// 1. NOMINAL GREEN TELEMETRY
// ==========================================
export const getGreenSkills = memoize(() => {
  const greenSkillQueue = z.array(EsiSkillQueueSchema).parse(clone(mockSkillQueueRaw));
  const firstSkillStart = new Date(greenSkillQueue[0]!.start_date!).getTime();
  const queueOffset = nowMs - TWO_HOURS * msPerHour - firstSkillStart;
  const greenSkills = greenSkillQueue.map((sq) => ({
    ...sq,
    start_date: sq.start_date ? shiftDate(sq.start_date, queueOffset) : undefined,
    finish_date: sq.finish_date ? shiftDate(sq.finish_date, queueOffset) : undefined,
  }));
  return z.array(EsiSkillQueueSchema).parse(greenSkills);
});

export const getGreenCharSkills = (totalSp = DEFAULT_GREEN_TOTAL_SP) => {
  const baseCharSkills = EsiCharacterSkillsResponseSchema.parse(clone(characterSkillsRaw));
  const greenCharSkills: EsiCharacterSkillsResponse = {
    ...baseCharSkills,
    total_sp: totalSp,
    skills: [
      ...baseCharSkills.skills,
      { skill_id: 3387, active_skill_level: 0, trained_skill_level: 0, skillpoints_in_skill: 0 },
      { skill_id: 24625, active_skill_level: 0, trained_skill_level: 0, skillpoints_in_skill: 0 },
    ],
  };
  return EsiCharacterSkillsResponseSchema.parse(greenCharSkills);
};

export const getGreenIndustry = memoize(() => {
  const baseIndustry = z.array(EsiIndustryJobSchema).parse(clone(mockIndustryJobsRaw));
  const activeJob = baseIndustry.find((j) => j.status === 'active')!;
  activeJob.end_date = new Date(nowMs + TWENTY_HOURS * msPerHour).toISOString();
  activeJob.start_date = new Date(nowMs - FIVE_HOURS * msPerHour).toISOString();
  return z.array(EsiIndustryJobSchema).parse([activeJob]);
});

export const getYellowIndustry = memoize(() => {
  const baseIndustry = z.array(EsiIndustryJobSchema).parse(clone(mockIndustryJobsRaw));
  const activeJob = baseIndustry.find((j) => j.status === 'active')!;
  activeJob.end_date = new Date(nowMs + TWO_HOURS * msPerHour).toISOString();
  activeJob.start_date = new Date(nowMs - TWENTY_HOURS * msPerHour).toISOString();
  return z.array(EsiIndustryJobSchema).parse([activeJob]);
});

export const getGreenPlanets = memoize(() => {
  return z.array(EsiPlanetSchema).parse(clone(mockPlanetsRaw));
});

const buildLayoutsForAllPlanets = (extractorExpiryIso: string): Record<number, EsiPlanetLayout> => {
  const planets = getGreenPlanets();
  const layouts: Record<number, EsiPlanetLayout> = {};
  for (const planet of planets) {
    const basePlanetLayout = EsiPlanetLayoutSchema.parse(clone(characterPlanetRaw));
    const layout: EsiPlanetLayout = {
      ...basePlanetLayout,
      pins: [
        ...basePlanetLayout.pins,
        {
          pin_id: 1001,
          type_id: 2256, // Temperate Launchpad (group 1048, 10,000 m3)
          contents: [],
        },
        {
          pin_id: 1002,
          type_id: 2848, // Barren Extractor Control Unit (group 1063)
          expiry_time: extractorExpiryIso,
        },
      ],
      routes: [
        ...(basePlanetLayout.routes ?? []),
        {
          route_id: 1001,
          source_pin_id: 1002,
          destination_pin_id: 1001,
          content_type_id: 2268,
          quantity: 1000,
        },
      ],
    };
    EsiPlanetLayoutSchema.parse(layout);
    layouts[planet.planet_id] = layout;
  }
  return layouts;
};

export const getGreenLayouts = memoize(() =>
  buildLayoutsForAllPlanets(new Date(nowMs + FIFTEEN_HOURS * msPerHour).toISOString())
);

export const getYellowLayouts = memoize(() =>
  buildLayoutsForAllPlanets(new Date(nowMs + FOUR_HOURS * msPerHour).toISOString())
);

// ==========================================
// 2. RED TELEMETRY STATES
// ==========================================
export const getRedSkills = memoize(() => {
  return z.array(EsiSkillQueueSchema).parse([]);
});

export const getRedLayouts = memoize(() =>
  buildLayoutsForAllPlanets(new Date(nowMs - FIVE_HOURS * msPerHour).toISOString())
);

export const getRedIndustryCharSkills = (totalSp = DEFAULT_RED_INDUSTRY_TOTAL_SP) => {
  const baseCharSkills = EsiCharacterSkillsResponseSchema.parse(clone(characterSkillsRaw));
  const redIndustryCharSkills: EsiCharacterSkillsResponse = {
    ...baseCharSkills,
    total_sp: totalSp,
    skills: [
      ...baseCharSkills.skills,
      { skill_id: 3387, active_skill_level: 5, trained_skill_level: 5, skillpoints_in_skill: 1280000 },
      { skill_id: 24625, active_skill_level: 0, trained_skill_level: 0, skillpoints_in_skill: 0 },
    ],
  };
  return EsiCharacterSkillsResponseSchema.parse(redIndustryCharSkills);
};
