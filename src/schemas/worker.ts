import { z } from 'zod';
import { EsiCorporationStructureSchema } from './esi/corporation';
import {
  AlertsContextSchema,
  CharacterMetricsFieldsShape,
  IndyTimerEntrySchema,
  LogEntrySchema,
  optionalFromNullable,
  PiTimerEntrySchema,
  SkillsContextSchema,
  StatusLightSchema,
} from './storage';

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
    ...CharacterMetricsFieldsShape,
    skills: StatusLightSchema.exactOptional(),
    industry: StatusLightSchema.exactOptional(),
    pi: StatusLightSchema.exactOptional(),
    walletStatus: StatusLightSchema.exactOptional(),
    mailStatus: StatusLightSchema.exactOptional(),
    cloneStatus: StatusLightSchema.exactOptional(),
    locationStatus: StatusLightSchema.exactOptional(),
    structureStatus: StatusLightSchema.exactOptional(),
    warStatus: StatusLightSchema.exactOptional(),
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
      activeSkillFinishAt: optionalFromNullable(z.number().finite()),
      queueFinishAt: optionalFromNullable(z.number().finite()),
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
      piTimers: optionalFromNullable(z.array(PiTimerEntrySchema)),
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
      indyTimers: optionalFromNullable(z.array(IndyTimerEntrySchema)),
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
          characters: z
            .array(
              z
                .object({
                  characterId: z.string().min(1),
                  characterName: z.string().min(1),
                  scopes: z.array(z.string()).optional(),
                })
                .strict()
            )
            .optional(),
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
