import { z } from 'zod';

export const VALID_EVE_SSO_ISSUERS = [
  'login.eveonline.com',
  'https://login.eveonline.com',
] as const;

export const EveSsoTokenResponseSchema = z.object({
  access_token: z.string(),
  expires_in: z.number().int().positive(),
  token_type: z.string(),
  refresh_token: z.string(),
}).strict();

export type EveSsoTokenResponse = z.infer<typeof EveSsoTokenResponseSchema>;

export const EsiTokenRefreshResponseSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().int().positive().optional(),
  token_type: z.string().optional(),
  refresh_token: z.string().min(1).optional(),
}).strict();

export type EsiTokenRefreshResponse = z.infer<typeof EsiTokenRefreshResponseSchema>;

export const EsiOAuthErrorResponseSchema = z.object({
  error: z.string(),
  error_description: z.string().optional(),
  error_uri: z.string().optional(),
  sso_status: z.number().int().optional(),
}).strict();

export type EsiOAuthErrorResponse = z.infer<typeof EsiOAuthErrorResponseSchema>;

export const EveSsoJwtPayloadSchema = z.object({
  aud: z.union([z.string(), z.array(z.string())]).optional(),
  azp: z.string().optional(),
  exp: z.number().int().positive(),
  iat: z.number().int().positive().optional(),
  iss: z.enum(VALID_EVE_SSO_ISSUERS),
  jti: z.string().optional(),
  kid: z.string().optional(),
  name: z.string(),
  owner: z.string().optional(),
  region: z.string().optional(),
  sub: z.string(),
  tenant: z.string().optional(),
  tier: z.string().optional(),
  scp: z.union([z.string(), z.array(z.string())]).optional(),
}).strict();

export type EveSsoJwtPayload = z.infer<typeof EveSsoJwtPayloadSchema>;

export const CharacterAuthSchema = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
  characterName: z.string().min(1),
  scopes: z.array(z.string().min(1)).optional(),
}).strict();

export type CharacterAuth = z.infer<typeof CharacterAuthSchema>;
export type CharacterAuthToken = z.infer<typeof CharacterAuthSchema>;

export const AuthDictionarySchema = z.record(z.string().min(1), CharacterAuthSchema);

export type AuthDictionary = z.infer<typeof AuthDictionarySchema>;
