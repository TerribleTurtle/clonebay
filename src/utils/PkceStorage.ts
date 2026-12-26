import { z } from 'zod';
import { logger } from './logger';
import { safeSessionStorage } from './storageAdapter';

const PENDING_AUTH_TARGET_KEY = 'oauth_pending_target';
const AUTH_FEEDBACK_KEY = 'oauth_auth_feedback';

const PendingAuthTargetSchema = z
  .object({
    characterId: z.string().min(1),
    characterName: z.string().min(1),
    hasRequestedPacks: z.boolean(),
  })
  .strict();

export type PendingAuthTarget = z.infer<typeof PendingAuthTargetSchema>;

const AuthFeedbackSchema = z
  .object({
    type: z.enum(['success', 'warning']),
    title: z.string().min(1),
    description: z.string().optional(),
  })
  .strict();

export type AuthFeedback = z.infer<typeof AuthFeedbackSchema>;

export function setPkceState(state: string): void {
  safeSessionStorage.setItem('oauth_state', state);
}

export function getPkceState(): string | null {
  return safeSessionStorage.getItem('oauth_state');
}

export function setCodeVerifier(verifier: string): void {
  safeSessionStorage.setItem('code_verifier', verifier);
}

export function getCodeVerifier(): string | null {
  return safeSessionStorage.getItem('code_verifier');
}

export function setPendingAuthTarget(target: PendingAuthTarget): void {
  safeSessionStorage.setItem(PENDING_AUTH_TARGET_KEY, JSON.stringify(target));
}

export function getPendingAuthTarget(): PendingAuthTarget | null {
  const raw = safeSessionStorage.getItem(PENDING_AUTH_TARGET_KEY);
  if (!raw) return null;
  try {
    const parsed = PendingAuthTargetSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) {
      safeSessionStorage.removeItem(PENDING_AUTH_TARGET_KEY);
      return null;
    }
    return parsed.data;
  } catch (err) {
    logger.error('Failed to parse pending auth target from sessionStorage', err);
    safeSessionStorage.removeItem(PENDING_AUTH_TARGET_KEY);
    return null;
  }
}

export function setAuthFeedback(feedback: AuthFeedback): void {
  safeSessionStorage.setItem(AUTH_FEEDBACK_KEY, JSON.stringify(feedback));
}

export function consumeAuthFeedback(): AuthFeedback | null {
  const raw = safeSessionStorage.getItem(AUTH_FEEDBACK_KEY);
  if (!raw) return null;
  safeSessionStorage.removeItem(AUTH_FEEDBACK_KEY);
  try {
    const parsed = AuthFeedbackSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch (err) {
    logger.error('Failed to parse auth feedback from sessionStorage', err);
    return null;
  }
}

export function clearPkceData(): void {
  safeSessionStorage.removeItem('oauth_state');
  safeSessionStorage.removeItem('code_verifier');
  safeSessionStorage.removeItem(PENDING_AUTH_TARGET_KEY);
}
