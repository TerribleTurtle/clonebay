import { z, ZodIssue } from 'zod';
import { logger } from '../utils/logger';

function isAllowedCallbackUrl(value: string): boolean {
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(value);
  } catch (err) {
    logger.devWarn('Invalid EVE callback URL format', err);
    return false;
  }
  if (parsedUrl.username !== '' || parsedUrl.password !== '') {
    return false;
  }
  if (parsedUrl.protocol === 'https:') {
    return true;
  }
  if (
    parsedUrl.protocol === 'http:' &&
    (parsedUrl.hostname === 'localhost' || parsedUrl.hostname === '127.0.0.1')
  ) {
    return true;
  }
  return false;
}

export const EnvSchema = z.object({
  NEXT_PUBLIC_EVE_CLIENT_ID: z.string().min(1, "EVE Client ID is required"),
  NEXT_PUBLIC_EVE_CALLBACK_URL: z
    .string()
    .trim()
    .transform((value) => (value.length === 0 ? undefined : value))
    .refine((value) => value === undefined || isAllowedCallbackUrl(value), {
      message:
        'EVE Callback URL must be a valid https:// URL (or http://localhost / http://127.0.0.1)',
    })
    .optional(),
}).strict();

export type Env = z.infer<typeof EnvSchema>;

const parsed = EnvSchema.safeParse({
  NEXT_PUBLIC_EVE_CLIENT_ID: import.meta.env.NEXT_PUBLIC_EVE_CLIENT_ID,
  NEXT_PUBLIC_EVE_CALLBACK_URL: import.meta.env.NEXT_PUBLIC_EVE_CALLBACK_URL,
});

if (!parsed.success) {
  const errs = parsed.error.issues;
  logger.error("Environment validation failed:", errs);
  throw new Error(`Environment validation failed: ${errs.map((err: ZodIssue) => err.message).join(', ')}`);
}

export const ENV: Env = parsed.data;
