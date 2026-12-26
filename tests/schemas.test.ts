/* eslint-disable max-lines */
import { describe, it, expect } from 'vitest';
import { EsiIndustryJobSchema, EsiMarketOrderSchema, EsiSkillQueueSchema } from '../src/schemas/esi';
import mockIndustryJobsRaw from './fixtures/mockIndustryJobs.json';
import {
  EsiTokenRefreshResponseSchema,
  EsiOAuthErrorResponseSchema,
  EveSsoJwtPayloadSchema,
  CharacterAuthSchema,
  AuthDictionarySchema,
} from '../src/schemas/auth';
import {
  CacheEntrySchema,
  NameCacheRecordSchema,
  LogEntrySchema,
  CharacterConfigSchema,
  CharacterStatusSchema,
  PersistedEnvelopeSchema,
  PersistedBoundStateSchema,
  PersistedConfigStateSchema,
  PersistedLogStateSchema,
  PersistedSettingsStateSchema,
} from '../src/schemas/storage';
import { EsiMetricsUpdatePayloadSchema } from '../src/schemas/worker';
import { DEFAULT_OFFLINE_STATUS } from '../src/store/slices/types';
import { mockFleet } from '../src/utils/mockFleet';
import { configSchema } from '../src/lib/schemas/configSchema';
import mockOauth from './fixtures/mockOauth.json';

describe('ESI Schema Validation', () => {
  describe('EsiMarketOrderSchema', () => {
    it('should correctly parse a valid market order payload', () => {
      const validPayload = {
        duration: 30,
        escrow: 45.6,
        is_buy_order: true,
        is_corporation: false,
        issued: "2016-09-03T05:12:25Z",
        location_id: 60003760,
        min_volume: 1,
        order_id: 123456789,
        price: 33.3,
        range: "station",
        region_id: 10000002,
        type_id: 34,
        volume_remain: 4422,
        volume_total: 123456
      };

      const result = EsiMarketOrderSchema.safeParse(validPayload);
      expect(result.success).toBe(true);
    });

    it('should reject a payload with unknown keys (strict mode)', () => {
      const invalidPayload = {
        duration: 30,
        is_corporation: false,
        issued: "2016-09-03T05:12:25Z",
        location_id: 60003760,
        order_id: 123456789,
        price: 33.3,
        range: "station",
        region_id: 10000002,
        type_id: 34,
        volume_remain: 4422,
        volume_total: 123456,
        unknown_hallucinated_key: "bad"
      };

      const result = EsiMarketOrderSchema.safeParse(invalidPayload);
      expect(result.success).toBe(false);
    });

    it('should parse a valid sell order missing optional buy fields', () => {
      const sellOrderPayload = {
        duration: 90,
        is_corporation: true,
        issued: "2016-09-03T05:12:25Z",
        location_id: 60003760,
        order_id: 987654321,
        price: 1000.5,
        range: "region",
        region_id: 10000002,
        type_id: 35,
        volume_remain: 10,
        volume_total: 10
      };

      const result = EsiMarketOrderSchema.safeParse(sellOrderPayload);
      expect(result.success).toBe(true);
    });
  });

  describe('EsiSkillQueueSchema', () => {
    it('should reject when start_date >= finish_date', () => {
      const invalid = {
        queue_position: 0,
        skill_id: 123,
        start_date: "2026-06-13T10:00:00Z",
        finish_date: "2026-06-13T10:00:00Z",
        level_start_sp: 0,
        training_start_sp: 0,
        level_end_sp: 250,
        finished_level: 1
      };
      const result = EsiSkillQueueSchema.safeParse(invalid);
      expect(result.success).toBe(false);
    });

    it('should reject when SP math is invalid (level_start_sp > training_start_sp)', () => {
      const invalid = {
        queue_position: 0,
        skill_id: 123,
        level_start_sp: 500,
        training_start_sp: 250,
        level_end_sp: 1000,
        finished_level: 2
      };
      const result = EsiSkillQueueSchema.safeParse(invalid);
      expect(result.success).toBe(false);
    });

    it('should reject when training_start_sp >= level_end_sp', () => {
      const invalid = {
        queue_position: 0,
        skill_id: 123,
        level_start_sp: 0,
        training_start_sp: 250,
        level_end_sp: 250,
        finished_level: 1
      };
      const result = EsiSkillQueueSchema.safeParse(invalid);
      expect(result.success).toBe(false);
    });

    it('should reject when finished_level === 1 but level_start_sp !== 0', () => {
      const invalid = {
        queue_position: 0,
        skill_id: 123,
        level_start_sp: 10,
        training_start_sp: 10,
        level_end_sp: 250,
        finished_level: 1
      };
      const result = EsiSkillQueueSchema.safeParse(invalid);
      expect(result.success).toBe(false);
    });

    it('should accept paused/unstarted entries omitting optional SP fields and finished_level 0 while keeping strict mode', () => {
      expect(
        EsiSkillQueueSchema.safeParse({
          queue_position: 0,
          skill_id: 3436,
          finished_level: 0,
        }).success
      ).toBe(true);
      expect(
        EsiSkillQueueSchema.safeParse({
          queue_position: 0,
          skill_id: 3436,
          finished_level: 1,
          unknown_key: true,
        }).success
      ).toBe(false);
    });
  });

  describe('EsiIndustryJobSchema', () => {
    const baseJob = EsiIndustryJobSchema.parse(mockIndustryJobsRaw[0]);

    it('accepts pause_date (ISO string or null) and activity_id 7 (Reverse Engineering) and 11 (Reactions)', () => {
      expect(
        EsiIndustryJobSchema.safeParse({
          ...baseJob,
          activity_id: 11,
          status: 'paused',
          pause_date: '2026-06-03T12:00:00Z',
        }).success
      ).toBe(true);
      expect(
        EsiIndustryJobSchema.safeParse({
          ...baseJob,
          activity_id: 7,
          pause_date: null,
        }).success
      ).toBe(true);
      expect(
        EsiIndustryJobSchema.safeParse({
          ...baseJob,
          unexpected_field: 'nope',
        }).success
      ).toBe(false);
    });
  });

  describe('configSchema', () => {
    it('should reject if walletYellowThreshold <= walletRedThreshold', () => {
      const invalid = {
        walletYellowThreshold: 100,
        walletRedThreshold: 100
      };
      const result = configSchema.safeParse(invalid);
      expect(result.success).toBe(false);

      const invalid2 = {
        walletYellowThreshold: 50,
        walletRedThreshold: 100
      };
      const result2 = configSchema.safeParse(invalid2);
      expect(result2.success).toBe(false);
    });

    it('should parse valid config', () => {
      const valid = {
        walletYellowThreshold: 200,
        walletRedThreshold: 100
      };
      const result = configSchema.safeParse(valid);
      expect(result.success).toBe(true);
    });

    it('should reject unknown keys in strict mode', () => {
      const result = configSchema.safeParse({
        walletYellowThreshold: 200,
        walletRedThreshold: 100,
        unexpectedKey: true,
      });
      expect(result.success).toBe(false);
    });
  });

  describe('Auth Schemas (.strict())', () => {
    it('EsiTokenRefreshResponseSchema parses valid refresh payload and rejects unknown keys', () => {
      expect(EsiTokenRefreshResponseSchema.safeParse(mockOauth).success).toBe(true);
      expect(
        EsiTokenRefreshResponseSchema.safeParse({
          ...mockOauth,
          unexpected_field: 'intruder',
        }).success
      ).toBe(false);
    });

    it('EsiOAuthErrorResponseSchema parses OAuth error JSON and rejects unknown keys', () => {
      expect(
        EsiOAuthErrorResponseSchema.safeParse({
          error: 'invalid_grant',
          error_description: 'The refresh token is expired.',
          sso_status: 400,
        }).success
      ).toBe(true);
      expect(
        EsiOAuthErrorResponseSchema.safeParse({
          error: 'invalid_grant',
          unexpected_field: true,
        }).success
      ).toBe(false);
    });

    it('EveSsoJwtPayloadSchema enforces valid issuer, positive exp, and strict keys', () => {
      const payloadSegment = mockOauth.access_token.split('.')[1];
      if (!payloadSegment) {
        throw new Error('Invalid mockOauth.access_token JWT fixture');
      }
      const normalized = payloadSegment.replace(/-/g, '+').replace(/_/g, '/');
      const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
      const baseJwt: Record<string, unknown> = JSON.parse(atob(padded));
      expect(EveSsoJwtPayloadSchema.safeParse(baseJwt).success).toBe(true);
      expect(
        EveSsoJwtPayloadSchema.safeParse({ ...baseJwt, iss: 'https://login.eveonline.com' }).success
      ).toBe(true);
      expect(
        EveSsoJwtPayloadSchema.safeParse({ ...baseJwt, iss: 'https://evil.example.com' }).success
      ).toBe(false);
      expect(
        EveSsoJwtPayloadSchema.safeParse({ ...baseJwt, unknown_claim: 'x' }).success
      ).toBe(false);
    });

    it('CharacterAuthSchema and AuthDictionarySchema enforce strict non-empty auth fields', () => {
      expect(
        CharacterAuthSchema.safeParse({
          accessToken: 'acc',
          refreshToken: 'ref',
          characterName: 'Pilot',
        }).success
      ).toBe(true);
      expect(
        CharacterAuthSchema.safeParse({
          accessToken: 'acc',
          refreshToken: 'ref',
          characterName: 'Pilot',
          scopes: ['esi-skills.read_skills.v1'],
        }).success
      ).toBe(true);
      expect(
        CharacterAuthSchema.safeParse({
          accessToken: 'acc',
          refreshToken: 'ref',
          characterName: 'Pilot',
          scopes: [''],
        }).success
      ).toBe(false);
      expect(
        CharacterAuthSchema.safeParse({
          accessToken: 'acc',
          refreshToken: 'ref',
          characterName: 'Pilot',
          extra: 'nope',
        }).success
      ).toBe(false);
      expect(
        AuthDictionarySchema.safeParse({
          '2112345678': {
            accessToken: 'acc',
            refreshToken: 'ref',
            characterName: 'Pilot',
          },
        }).success
      ).toBe(true);
    });
  });

  describe('Storage & Persistence Schemas (.strict())', () => {
    it('validates CacheEntrySchema, NameCacheRecordSchema, LogEntrySchema, and CharacterConfigSchema strictly', () => {
      expect(
        CacheEntrySchema.safeParse({
          data: { ok: true },
          eTag: '"etag"',
          expires: 1700000000000,
          lastAccessed: 1700000000000,
        }).success
      ).toBe(true);
      expect(
        CacheEntrySchema.safeParse({
          data: null,
          eTag: null,
          expires: 1700000000000,
          extraField: 1,
        }).success
      ).toBe(false);

      expect(NameCacheRecordSchema.safeParse({ '30000142': 'Jita' }).success).toBe(true);
      expect(NameCacheRecordSchema.safeParse({ invalidKey: 'Jita' }).success).toBe(false);

      expect(
        LogEntrySchema.safeParse({
          id: 'log-1',
          timestamp: 1700000000000,
          level: 'info',
          message: 'Booted',
          source: 'main',
        }).success
      ).toBe(true);
      expect(
        LogEntrySchema.safeParse({
          id: 'log-1',
          timestamp: 1700000000000,
          level: 'info',
          message: 'Booted',
          source: 'main',
          injected: 'bad',
        }).success
      ).toBe(false);

      expect(
        CharacterConfigSchema.safeParse({
          visibility: {
            trackSkills: true,
            trackPi: true,
            trackIndy: true,
            trackMail: false,
            trackWar: true,
          },
          overrides: { walletRed: 100_000_000 },
        }).success
      ).toBe(true);
      expect(
        CharacterConfigSchema.safeParse({
          visibility: {
            trackSkills: true,
            trackPi: true,
            trackIndy: true,
            trackMail: false,
            extraFlag: true,
          },
          overrides: {},
        }).success
      ).toBe(false);
    });

    it('validates mockFleet-hydrated CharacterStatus and persisted store envelopes strictly', () => {
      for (const pilot of mockFleet) {
        const statusCandidate = {
          ...DEFAULT_OFFLINE_STATUS,
          name: pilot.characterName,
          isk: pilot.isk,
          totalSp: pilot.totalSp,
          location: pilot.location,
          ship: pilot.ship,
          clones: pilot.clones,
          fatigue: pilot.fatigue,
          transactions: { count: pilot.transactions.length },
          mail: { total_unread_count: pilot.mail.total_unread_count ?? 0, labels: [] },
          contracts: { count: pilot.contracts.length },
          marketOrders: { count: pilot.marketOrders.length },
        };
        expect(CharacterStatusSchema.safeParse(statusCandidate).success).toBe(true);
      }

      expect(
        PersistedEnvelopeSchema.safeParse({
          state: {},
          version: 0,
          isMockMode: false,
        }).success
      ).toBe(true);
      expect(
        PersistedEnvelopeSchema.safeParse({
          state: {},
          version: 0,
          extra: true,
        }).success
      ).toBe(false);

      expect(
        PersistedBoundStateSchema.safeParse({
          characters: { '2112345678': { ...DEFAULT_OFFLINE_STATUS, name: 'Pilot' } },
          lastPolled: null,
        }).success
      ).toBe(true);
      expect(
        PersistedConfigStateSchema.safeParse({ configs: {} }).success
      ).toBe(true);
      expect(
        PersistedLogStateSchema.safeParse({ logs: [] }).success
      ).toBe(true);
      expect(
        PersistedLogStateSchema.safeParse({ logs: 'not-an-array' }).success
      ).toBe(false);
      expect(
        PersistedSettingsStateSchema.safeParse({
          walletYellowThreshold: 500_000_000,
          walletRedThreshold: 100_000_000,
          isMockMode: false,
        }).success
      ).toBe(true);
      expect(
        PersistedSettingsStateSchema.safeParse({
          walletYellowThreshold: 50_000_000,
          walletRedThreshold: 100_000_000,
          isMockMode: false,
        }).success
      ).toBe(false);
    });

    it('preserves required StatusLight fields on CharacterStatusSchema and exactOptional lights on EsiMetricsUpdatePayloadSchema', () => {
      const partialWithoutLights = {
        name: null,
        isk: 1_000_000,
        locationName: null,
      };
      expect(CharacterStatusSchema.safeParse(partialWithoutLights).success).toBe(false);

      const fullStatusParsed = CharacterStatusSchema.safeParse({
        ...DEFAULT_OFFLINE_STATUS,
        name: null,
        isk: 1_000_000,
        locationName: null,
        grantedScopes: null,
      });
      expect(fullStatusParsed.success).toBe(true);
      if (fullStatusParsed.success) {
        expect(fullStatusParsed.data.name).toBeUndefined();
        expect(fullStatusParsed.data.locationName).toBeUndefined();
        expect(fullStatusParsed.data.grantedScopes).toBeUndefined();
        expect(fullStatusParsed.data.isk).toBe(1_000_000);
      }

      const withScopesParsed = CharacterStatusSchema.safeParse({
        ...DEFAULT_OFFLINE_STATUS,
        grantedScopes: ['esi-skills.read_skills.v1'],
        activeSkillFinishAt: 1700001000000,
        queueFinishAt: 1700500000000,
        piTimers: [
          {
            planetId: 40000001,
            planetName: 'Jita I',
            systemName: 'Jita',
            expiresAt: null,
            status: 'Red',
          },
        ],
        indyTimers: [
          {
            jobId: 501,
            activityId: 9,
            blueprintName: 'Reaction Formula',
            runs: 4,
            endAt: 1700009000000,
            jobStatus: 'active',
            status: 'Yellow',
          },
        ],
      });
      expect(withScopesParsed.success).toBe(true);
      if (withScopesParsed.success) {
        expect(withScopesParsed.data.grantedScopes).toEqual(['esi-skills.read_skills.v1']);
        expect(withScopesParsed.data.activeSkillFinishAt).toBe(1700001000000);
        expect(withScopesParsed.data.piTimers).toHaveLength(1);
        expect(withScopesParsed.data.indyTimers).toHaveLength(1);
      }

      const nullTimersParsed = CharacterStatusSchema.safeParse({
        ...DEFAULT_OFFLINE_STATUS,
        activeSkillFinishAt: null,
        queueFinishAt: null,
        piTimers: null,
        indyTimers: null,
      });
      expect(nullTimersParsed.success).toBe(true);
      if (nullTimersParsed.success) {
        expect(nullTimersParsed.data.activeSkillFinishAt).toBeUndefined();
        expect(nullTimersParsed.data.queueFinishAt).toBeUndefined();
        expect(nullTimersParsed.data.piTimers).toBeUndefined();
        expect(nullTimersParsed.data.indyTimers).toBeUndefined();
      }

      const metricsOmittedLights = EsiMetricsUpdatePayloadSchema.safeParse({
        characterId: '2112345678',
        name: null,
        isk: 1_000_000,
        locationName: null,
      });
      expect(metricsOmittedLights.success).toBe(true);
      if (metricsOmittedLights.success) {
        expect(metricsOmittedLights.data.name).toBeUndefined();
        expect(metricsOmittedLights.data.skills).toBeUndefined();
      }

      // Zod v4 exactOptional rejects explicit undefined on StatusLight fields
      expect(
        EsiMetricsUpdatePayloadSchema.safeParse({
          characterId: '2112345678',
          skills: undefined,
        }).success
      ).toBe(false);

      // Both schemas remain strict against unknown keys
      expect(
        EsiMetricsUpdatePayloadSchema.safeParse({
          characterId: '2112345678',
          unknownField: 'nope',
        }).success
      ).toBe(false);
    });
  });
});


