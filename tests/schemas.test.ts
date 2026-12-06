import { describe, it, expect } from 'vitest';
import { EsiMarketOrderSchema, EsiSkillQueueSchema } from '../src/schemas/esi';
import {
  EsiTokenRefreshResponseSchema,
  EsiOAuthErrorResponseSchema,
  EveSsoJwtPayloadSchema,
} from '../src/schemas/auth';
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
  });
});


