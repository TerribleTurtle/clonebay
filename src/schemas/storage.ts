import { z } from 'zod';
import {
  EsiClonesSchema,
  EsiContractSchema,
  EsiFatigueSchema,
  EsiLocationSchema,
  EsiMailLabelsSchema,
  EsiMarketOrderSchema,
  EsiShipSchema,
  EsiTransactionSchema,
} from './esi';
import { EsiCorporationStructureSchema } from './esi/corporation';

export const CacheEntrySchema = z
  .object({
    data: z.unknown(),
    eTag: z.string().nullable(),
    expires: z.number().finite(),
    lastAccessed: z.number().finite().optional(),
    totalPages: z.number().int().positive().optional(),
  })
  .strict();

export type CacheEntry = z.infer<typeof CacheEntrySchema>;

export const NameCacheKeySchema = z.string().regex(/^[1-9]\d*$/);
export const NameCacheRecordSchema = z.record(NameCacheKeySchema, z.string());
export type NameCacheRecord = z.infer<typeof NameCacheRecordSchema>;

export const LogLevelSchema = z.enum(['info', 'warn', 'error']);
export type LogLevel = z.infer<typeof LogLevelSchema>;

export const LogSourceSchema = z.enum(['main', 'worker']);
export type LogSource = z.infer<typeof LogSourceSchema>;

export const LogEntrySchema = z
  .object({
    id: z.string().min(1),
    timestamp: z.number().finite(),
    level: LogLevelSchema,
    message: z.string(),
    source: LogSourceSchema,
    data: z.unknown().optional(),
  })
  .strict();

export type LogEntry = z.infer<typeof LogEntrySchema>;

export const CharacterVisibilitySchema = z
  .object({
    trackSkills: z.boolean(),
    trackPi: z.boolean(),
    trackIndy: z.boolean(),
    trackMail: z.boolean(),
    trackWar: z.boolean().exactOptional(),
  })
  .strict();

export type CharacterVisibility = z.infer<typeof CharacterVisibilitySchema>;

export const CharacterOverridesSchema = z
  .object({
    walletYellow: z.number().min(0).exactOptional(),
    walletRed: z.number().min(0).exactOptional(),
  })
  .strict();

export type CharacterOverrides = z.infer<typeof CharacterOverridesSchema>;

export const ROLE_TAG_MAX_LENGTH = 24;
export const PILOT_NOTE_MAX_LENGTH = 160;

export const CharacterConfigSchema = z
  .object({
    visibility: CharacterVisibilitySchema,
    overrides: CharacterOverridesSchema,
    roleTag: z.string().max(ROLE_TAG_MAX_LENGTH).exactOptional(),
    note: z.string().max(PILOT_NOTE_MAX_LENGTH).exactOptional(),
  })
  .strict();

export type CharacterConfig = z.infer<typeof CharacterConfigSchema>;

export const StatusLightSchema = z.enum(['Green', 'Yellow', 'Red', 'Offline']);
export type StatusLight = z.infer<typeof StatusLightSchema>;

export const CountSummarySchema = z
  .object({
    count: z.number().int().min(0),
  })
  .strict();

export const optionalFromNullable = <T extends z.ZodType>(schema: T) =>
  z.preprocess((val) => (val === null ? undefined : val), schema.optional());

export const SkillsContextSchema = z
  .object({
    activeSkill: z.string(),
    timeRemaining: z.number(),
    queue: z.array(z.string()),
    activeSkillFinishAt: optionalFromNullable(z.number().finite()),
    queueFinishAt: optionalFromNullable(z.number().finite()),
  })
  .strict();

export const PiTimerEntrySchema = z
  .object({
    planetId: z.number().int().positive(),
    pinId: z.number().int().positive().optional(),
    planetName: z.string().min(1),
    systemName: z.string().min(1),
    planetType: z.string().optional(),
    expiresAt: z.number().finite().nullable(),
    status: StatusLightSchema,
  })
  .strict();

export type PiTimerEntry = z.infer<typeof PiTimerEntrySchema>;

export const IndyTimerEntrySchema = z
  .object({
    jobId: z.number().int().positive(),
    activityId: z.number().int().positive(),
    blueprintName: z.string().min(1),
    locationName: z.string().optional(),
    runs: z.number().int().min(1),
    endAt: z.number().finite(),
    jobStatus: z.string().min(1),
    status: StatusLightSchema,
  })
  .strict();

export type IndyTimerEntry = z.infer<typeof IndyTimerEntrySchema>;

export const SpContextSchema = z
  .object({
    current: z.number(),
    unallocated: z.number(),
    ratePerHour: z.number(),
  })
  .strict();

export const AlertsContextSchema = z
  .object({
    alerts: z.array(z.string()),
  })
  .strict();

export const CloneContextEntrySchema = z
  .object({
    locationName: z.string(),
    implants: z.array(z.string()),
  })
  .strict();

export const MailContextSchema = z
  .object({
    unreadSubjects: z.array(z.string()),
  })
  .strict();

export const CharacterMetricsFieldsShape = {
  name: optionalFromNullable(z.string()),
  authExpired: optionalFromNullable(z.boolean()),
  grantedScopes: optionalFromNullable(z.array(z.string())),
  activeSkillFinishAt: optionalFromNullable(z.number().finite()),
  queueFinishAt: optionalFromNullable(z.number().finite()),
  piTimers: optionalFromNullable(z.array(PiTimerEntrySchema)),
  indyTimers: optionalFromNullable(z.array(IndyTimerEntrySchema)),
  isk: optionalFromNullable(z.number()),
  totalSp: optionalFromNullable(z.number()),
  unallocatedSp: optionalFromNullable(z.number()),
  maxClones: optionalFromNullable(z.number()),
  locationId: optionalFromNullable(z.number()),
  locationName: optionalFromNullable(z.string()),
  stationId: optionalFromNullable(z.number()),
  stationName: optionalFromNullable(z.string()),
  structureId: optionalFromNullable(z.number()),
  structureName: optionalFromNullable(z.string()),
  location: optionalFromNullable(EsiLocationSchema),
  ship: optionalFromNullable(EsiShipSchema),
  shipTypeName: optionalFromNullable(z.string()),
  structures: optionalFromNullable(z.array(EsiCorporationStructureSchema)),
  clones: optionalFromNullable(EsiClonesSchema),
  fatigue: optionalFromNullable(EsiFatigueSchema),
  transactions: optionalFromNullable(z.union([CountSummarySchema, z.array(EsiTransactionSchema)])),
  mail: optionalFromNullable(EsiMailLabelsSchema),
  contracts: optionalFromNullable(z.union([CountSummarySchema, z.array(EsiContractSchema)])),
  marketOrders: optionalFromNullable(z.union([CountSummarySchema, z.array(EsiMarketOrderSchema)])),
  skillsContext: optionalFromNullable(SkillsContextSchema),
  spContext: optionalFromNullable(SpContextSchema),
  piContext: optionalFromNullable(AlertsContextSchema),
  indyContext: optionalFromNullable(AlertsContextSchema),
  clonesContext: optionalFromNullable(z.array(CloneContextEntrySchema)),
  mailContext: optionalFromNullable(MailContextSchema),
  warContext: optionalFromNullable(AlertsContextSchema),
};

export const CharacterStatusSchema = z
  .object({
    ...CharacterMetricsFieldsShape,
    skills: StatusLightSchema,
    industry: StatusLightSchema,
    pi: StatusLightSchema,
    walletStatus: StatusLightSchema,
    mailStatus: StatusLightSchema,
    cloneStatus: StatusLightSchema,
    locationStatus: StatusLightSchema,
    structureStatus: StatusLightSchema,
    warStatus: StatusLightSchema,
  })
  .strict();

export type CharacterStatus = z.infer<typeof CharacterStatusSchema>;

export const PersistedEnvelopeSchema = z
  .object({
    state: z.record(z.string(), z.unknown()),
    version: z.number().int().min(0).exactOptional(),
    isMockMode: z.boolean().exactOptional(),
  })
  .strict();

export type PersistedEnvelope = z.infer<typeof PersistedEnvelopeSchema>;

export const PersistedBoundStateSchema = z
  .object({
    characters: z.record(z.string().min(1), CharacterStatusSchema),
    lastPolled: z.number().nullable().optional(),
  })
  .strict();

export type PersistedBoundState = z.infer<typeof PersistedBoundStateSchema>;

export const PersistedConfigStateSchema = z
  .object({
    configs: z.record(z.string().min(1), CharacterConfigSchema),
  })
  .strict();

export type PersistedConfigState = z.infer<typeof PersistedConfigStateSchema>;

export const PersistedLogStateSchema = z
  .object({
    logs: z.array(LogEntrySchema),
  })
  .strict();

export type PersistedLogState = z.infer<typeof PersistedLogStateSchema>;

export const PersistedSettingsStateSchema = z
  .object({
    walletYellowThreshold: z.number().min(0),
    walletRedThreshold: z.number().min(0),
    isMockMode: z.boolean().exactOptional(),
    viewMode: z.enum(['cards', 'table']).exactOptional(),
    sortBy: z.enum(['alerts', 'name', 'isk', 'timer']).exactOptional(),
    tableDensity: z.enum(['triage', 'expanded']).exactOptional(),
    audioAlertsEnabled: z.boolean().exactOptional(),
    desktopAlertsEnabled: z.boolean().exactOptional(),
  })
  .strict()
  .refine((data) => data.walletYellowThreshold > data.walletRedThreshold, {
    message: 'Yellow threshold must be strictly greater than Red threshold',
    path: ['walletYellowThreshold'],
  });

export type PersistedSettingsState = z.infer<typeof PersistedSettingsStateSchema>;
