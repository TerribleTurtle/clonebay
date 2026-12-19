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
import {
  AlertsContextSchema,
  CloneContextEntrySchema,
  CountSummarySchema,
  LogEntrySchema,
  MailContextSchema,
  OrdersContextSchema,
  SkillsContextSchema,
  SpContextSchema,
  StatusLightSchema,
} from './storage';

const optionalFromNullable = <T extends z.ZodType>(schema: T) =>
  z.preprocess((val) => (val === null ? undefined : val), schema.optional());

export const WorkerInboundMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('PING') }).strict(),
  z
    .object({
      type: z.literal('START_POLLING'),
      isMockMode: z.boolean().optional(),
    })
    .strict(),
  z.object({ type: z.literal('STOP_POLLING') }).strict(),
]);

export type WorkerInboundMessage = z.infer<typeof WorkerInboundMessageSchema>;

export const EsiMetricsUpdatePayloadSchema = z
  .object({
    characterId: z.string().min(1),
    name: optionalFromNullable(z.string()),
    authExpired: optionalFromNullable(z.boolean()),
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
    skills: StatusLightSchema.exactOptional(),
    industry: StatusLightSchema.exactOptional(),
    pi: StatusLightSchema.exactOptional(),
    walletStatus: StatusLightSchema.exactOptional(),
    mailStatus: StatusLightSchema.exactOptional(),
    cloneStatus: StatusLightSchema.exactOptional(),
    locationStatus: StatusLightSchema.exactOptional(),
    structureStatus: StatusLightSchema.exactOptional(),
    warStatus: StatusLightSchema.exactOptional(),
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
    ordersContext: optionalFromNullable(OrdersContextSchema),
    mailContext: optionalFromNullable(MailContextSchema),
    warContext: optionalFromNullable(AlertsContextSchema),
  })
  .strict();

export type EsiMetricsUpdatePayload = z.infer<typeof EsiMetricsUpdatePayloadSchema>;

export const EsiDataUpdatePayloadSchema = z.discriminatedUnion('dataType', [
  z
    .object({
      characterId: z.string().min(1),
      dataType: z.literal('skills'),
      status: StatusLightSchema,
      data: z.unknown().optional(),
      skillsContext: optionalFromNullable(SkillsContextSchema),
      maxClones: optionalFromNullable(z.number()),
    })
    .strict(),
  z
    .object({
      characterId: z.string().min(1),
      dataType: z.literal('pi'),
      status: StatusLightSchema,
      data: z.unknown().optional(),
      piContext: optionalFromNullable(AlertsContextSchema),
      maxClones: optionalFromNullable(z.number()),
    })
    .strict(),
  z
    .object({
      characterId: z.string().min(1),
      dataType: z.literal('industry'),
      status: StatusLightSchema,
      data: z.unknown().optional(),
      indyContext: optionalFromNullable(AlertsContextSchema),
      maxClones: optionalFromNullable(z.number()),
    })
    .strict(),
  z
    .object({
      characterId: z.string().min(1),
      dataType: z.literal('structures'),
      status: StatusLightSchema,
      data: z.array(EsiCorporationStructureSchema).nullable().optional(),
      maxClones: optionalFromNullable(z.number()),
    })
    .strict(),
  z
    .object({
      characterId: z.string().min(1),
      dataType: z.literal('war'),
      status: StatusLightSchema,
      warContext: optionalFromNullable(AlertsContextSchema),
      data: z
        .object({
          warStatus: StatusLightSchema.optional(),
          warContext: optionalFromNullable(AlertsContextSchema),
        })
        .strict()
        .nullable()
        .optional(),
      maxClones: optionalFromNullable(z.number()),
    })
    .strict(),
]);

export type EsiDataUpdatePayload = z.infer<typeof EsiDataUpdatePayloadSchema>;

export const WorkerOutboundMessageSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('PONG') }).strict(),
  z.object({ type: z.literal('WORKER_STOPPED') }).strict(),
  z
    .object({
      type: z.literal('POLL_COMPLETE'),
      timestamp: z.number().finite(),
    })
    .strict(),
  z
    .object({
      type: z.literal('AUTH_SYNC'),
      payload: z
        .object({
          authenticatedIds: z.array(z.string().min(1)),
        })
        .strict(),
    })
    .strict(),
  z
    .object({
      type: z.literal('WORKER_LOG'),
      payload: LogEntrySchema,
    })
    .strict(),
  z
    .object({
      type: z.literal('ESI_METRICS_UPDATE'),
      payload: EsiMetricsUpdatePayloadSchema,
    })
    .strict(),
  z
    .object({
      type: z.literal('ESI_DATA_UPDATE'),
      payload: EsiDataUpdatePayloadSchema,
    })
    .strict(),
]);

export type WorkerOutboundMessage = z.infer<typeof WorkerOutboundMessageSchema>;
