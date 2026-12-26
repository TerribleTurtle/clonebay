import type { StatusLight } from '../schemas/storage';

export interface DemoPilotProfile {
  readonly roleTag: string;
  readonly note: string;
  readonly locationName: string;
  readonly shipTypeName: string;
  readonly spRatePerHour: number;
  readonly activeSkill: string;
  readonly activeSkillHours: number | null;
  readonly queueDays: number;
  readonly piStatus: StatusLight;
  readonly piOffsetHours: number;
  readonly piPlanetName: string;
  readonly piSystemName: string;
  readonly piPlanetType: string;
  readonly indyStatus: StatusLight;
  readonly indyOffsetHours: number;
  readonly indyBlueprint: string;
  readonly indyRuns: number;
  readonly indyAlert?: string;
  readonly warStatus: StatusLight;
  readonly warAlert?: string;
  readonly fatigueMinutes?: number;
}

const RATE_VEX = 2430;
const RATE_SORA = 2340;
const RATE_NYX = 2520;
const RATE_OMEGA = 2700;
const RATE_HEK = 2250;
const SKILL_H_SHORT = 13;
const SKILL_H_LONG_A = 28;
const SKILL_H_LONG_B = 34;
const QUEUE_DAYS_VEX = 42;
const QUEUE_DAYS_SORA = 38;
const QUEUE_DAYS_NYX = 54;
const QUEUE_DAYS_OMEGA = 65;
const QUEUE_DAYS_HEK = 49;
const PI_H_EXPIRED = -5;
const PI_H_WARN = 3.5;
const PI_H_NOMINAL = 15;
const PI_H_LONG_A = 29;
const PI_H_LONG_B = 31;
const INDY_H_WARN = 2;
const INDY_H_NOMINAL = 20;
const INDY_H_LONG_A = 32;
const INDY_H_LONG_B = 36;
const RUNS_DEFAULT = 10;
const FATIGUE_MINUTES_SCOUT = 35;

export const DEMO_PILOT_ROLES: Readonly<
  Record<string, { readonly roleTag: string; readonly note: string }>
> = {
  '90000001': {
    roleTag: 'PI / Indy',
    note: 'Reset Sasta III extractor and refill 5 idle manufacturing slots in Jita 4-4.',
  },
  '90000002': {
    roleTag: 'WH Scout',
    note: 'Queue paused after Thera scan run; top up wallet from corp hangar.',
  },
  '90000003': {
    roleTag: 'DST Hauler',
    note: 'Amarr to Jita PI hauling loop; extractor expires inside 4 hours.',
  },
  '90000004': {
    roleTag: 'T2 Research',
    note: 'Perimeter research job finishes shortly; swap ME10 BPO next.',
  },
  '90000005': {
    roleTag: 'Exhumer Main',
    note: 'Dodixie moon belt fleet anchor; all timers healthy.',
  },
  '90000006': {
    roleTag: 'BR Logistics',
    note: 'Hek blockade runner standby for rapid fuel blocks.',
  },
};

export const DEMO_PROFILES: Readonly<Record<string, DemoPilotProfile>> = {
  '90000001': {
    ...DEMO_PILOT_ROLES['90000001']!,
    locationName: 'Jita',
    shipTypeName: 'Epithal',
    spRatePerHour: RATE_VEX,
    activeSkill: 'Drones IV',
    activeSkillHours: SKILL_H_SHORT,
    queueDays: QUEUE_DAYS_VEX,
    piStatus: 'Red',
    piOffsetHours: PI_H_EXPIRED,
    piPlanetName: 'Sasta III',
    piSystemName: 'Sasta',
    piPlanetType: 'temperate',
    indyStatus: 'Red',
    indyOffsetHours: INDY_H_NOMINAL,
    indyBlueprint: 'Rifter Blueprint',
    indyRuns: RUNS_DEFAULT,
    indyAlert: '5 empty manufacturing slots',
    warStatus: 'Green',
  },
  '90000002': {
    ...DEMO_PILOT_ROLES['90000002']!,
    locationName: 'Thera',
    shipTypeName: 'Astero',
    spRatePerHour: 0,
    activeSkill: 'None',
    activeSkillHours: null,
    queueDays: 0,
    piStatus: 'Green',
    piOffsetHours: PI_H_NOMINAL,
    piPlanetName: 'Sasta III',
    piSystemName: 'Sasta',
    piPlanetType: 'temperate',
    indyStatus: 'Green',
    indyOffsetHours: INDY_H_NOMINAL,
    indyBlueprint: 'Rifter Blueprint',
    indyRuns: RUNS_DEFAULT,
    warStatus: 'Red',
    warAlert: 'Active War Declaration: Goonswarm Federation',
    fatigueMinutes: FATIGUE_MINUTES_SCOUT,
  },
  '90000003': {
    ...DEMO_PILOT_ROLES['90000003']!,
    locationName: 'Amarr',
    shipTypeName: 'Bustard',
    spRatePerHour: RATE_SORA,
    activeSkill: 'Drones IV',
    activeSkillHours: SKILL_H_SHORT,
    queueDays: QUEUE_DAYS_SORA,
    piStatus: 'Yellow',
    piOffsetHours: PI_H_WARN,
    piPlanetName: 'Sasta III',
    piSystemName: 'Sasta',
    piPlanetType: 'temperate',
    indyStatus: 'Green',
    indyOffsetHours: INDY_H_NOMINAL,
    indyBlueprint: 'Rifter Blueprint',
    indyRuns: RUNS_DEFAULT,
    warStatus: 'Green',
  },
  '90000004': {
    ...DEMO_PILOT_ROLES['90000004']!,
    locationName: 'Perimeter',
    shipTypeName: 'Tengu',
    spRatePerHour: RATE_NYX,
    activeSkill: 'Drones IV',
    activeSkillHours: SKILL_H_SHORT,
    queueDays: QUEUE_DAYS_NYX,
    piStatus: 'Green',
    piOffsetHours: PI_H_NOMINAL,
    piPlanetName: 'Sasta III',
    piSystemName: 'Sasta',
    piPlanetType: 'temperate',
    indyStatus: 'Yellow',
    indyOffsetHours: INDY_H_WARN,
    indyBlueprint: 'Rifter Blueprint',
    indyRuns: RUNS_DEFAULT,
    indyAlert: 'Jita IV - Moon 4 - Rifter Blueprint: Job Completing Soon',
    warStatus: 'Green',
  },
  '90000005': {
    ...DEMO_PILOT_ROLES['90000005']!,
    locationName: 'Dodixie',
    shipTypeName: 'Hulk',
    spRatePerHour: RATE_OMEGA,
    activeSkill: 'Drones IV',
    activeSkillHours: SKILL_H_LONG_A,
    queueDays: QUEUE_DAYS_OMEGA,
    piStatus: 'Green',
    piOffsetHours: PI_H_LONG_A,
    piPlanetName: 'Sasta III',
    piSystemName: 'Sasta',
    piPlanetType: 'temperate',
    indyStatus: 'Green',
    indyOffsetHours: INDY_H_LONG_A,
    indyBlueprint: 'Rifter Blueprint',
    indyRuns: RUNS_DEFAULT,
    warStatus: 'Green',
  },
  '90000006': {
    ...DEMO_PILOT_ROLES['90000006']!,
    locationName: 'Hek',
    shipTypeName: 'Prowler',
    spRatePerHour: RATE_HEK,
    activeSkill: 'Drones IV',
    activeSkillHours: SKILL_H_LONG_B,
    queueDays: QUEUE_DAYS_HEK,
    piStatus: 'Green',
    piOffsetHours: PI_H_LONG_B,
    piPlanetName: 'Sasta III',
    piSystemName: 'Sasta',
    piPlanetType: 'temperate',
    indyStatus: 'Green',
    indyOffsetHours: INDY_H_LONG_B,
    indyBlueprint: 'Rifter Blueprint',
    indyRuns: RUNS_DEFAULT,
    warStatus: 'Green',
  },
};
