import 'server-only'
import { z } from 'zod'

const text = z.string().min(1)
const list = z.string().transform((s) => s.split(',').map((x) => x.trim()).filter(Boolean))
const key32 = z.string().regex(/^[0-9a-f]{64}$/i, 'must be 64 hex characters')

const Shared = z.object({
  APP_ENV: z.enum(['local', 'staging', 'production']),
  APP_ORIGIN: z.url().transform((u) => new URL(u).origin),
  DATABASE_URL: text,
  DATABASE_CA_CERT: z.string().optional(),
  SUPABASE_URL: z.url().transform((u) => u.replace(/\/$/, '')),
  SUPABASE_SECRET_KEY: text,
  TOKEN_ENCRYPTION_KEY: key32,
  RESEND_API_KEY: z.string().optional(),
  MAIL_FROM: z.string().optional(),
  MAILPIT_URL: z.url().default('http://127.0.0.1:54324'),
  OWNER_ALERT_EMAIL: z.email(),
  CONTACT_EMAIL: z.email(),
  APPLE_TEAM_ID: z.string().optional(),
  APPLE_KEY_ID: z.string().optional(),
  APPLE_PRIVATE_KEY: z.string().optional(),
  APPLE_CLIENT_ID: z.string().optional(),
})
const Web = Shared.extend({
  LINK_SIGNING_KEY: key32,
  HASH_KEY: key32,
  SMS_PROVIDER: z.enum(['off', 'test']).default('off'),
  SMS_HOOK_SECRET: z.string().regex(/^v1,whsec_/).optional(),
  SMS_DAILY_CAP: z.coerce.number().int().min(0).default(100),
  SMS_COUNTRIES: list.default(['+966']),
  SOCIAL_PROVIDERS: list.pipe(z.array(z.enum(['facebook', 'apple']))).default([]),
  CLIENT_IP_HEADER: z.string().optional(),
})
const Worker = Shared.extend({
  WORKER_SLOTS: z.coerce.number().int().min(1).max(16).default(4),
  CHROMIUM_PATH: z.string().optional(),
  // Switch off only where the host forbids Chromium's sandbox, and record that for the security audit.
  CHROMIUM_SANDBOX: z.enum(['on', 'off']).default('on'),
})

// Conditions that depend on more than one variable. Each names the variable to fix.
function crossChecks(e: z.infer<typeof Shared> & Partial<z.infer<typeof Web>>): string[] {
  const missing: string[] = []
  if (e.APP_ENV !== 'local') {
    if (!e.DATABASE_CA_CERT) missing.push('DATABASE_CA_CERT')
    // Staging may run without a mail service. Sign-in codes come from Supabase either way.
    if (e.APP_ENV === 'production' || e.RESEND_API_KEY || e.MAIL_FROM) {
      for (const k of ['RESEND_API_KEY', 'MAIL_FROM'] as const) if (!e[k]) missing.push(k)
    }
    if (e.SMS_PROVIDER === 'test' && e.APP_ENV === 'production') missing.push('SMS_PROVIDER')
    if ('HASH_KEY' in e && !e.CLIENT_IP_HEADER) missing.push('CLIENT_IP_HEADER')
  }
  if (e.SMS_PROVIDER === 'test' && !e.SMS_HOOK_SECRET) missing.push('SMS_HOOK_SECRET')
  if (e.SOCIAL_PROVIDERS?.includes('apple')) {
    for (const k of ['APPLE_TEAM_ID', 'APPLE_KEY_ID', 'APPLE_PRIVATE_KEY', 'APPLE_CLIENT_ID'] as const) {
      if (!e[k]) missing.push(k)
    }
  }
  return missing
}

export class EnvError extends Error {}

/** Reads and checks the environment. The error names variables and never shows a value (SEC2). */
export function parseEnv<T extends z.ZodType>(schema: T, source: NodeJS.ProcessEnv): z.infer<T> {
  // An empty line in .env means "not set".
  const given = Object.fromEntries(Object.entries(source).filter(([, v]) => v !== ''))
  const parsed = schema.safeParse(given)
  const names = parsed.success
    ? crossChecks(parsed.data as z.infer<typeof Web>)
    : [...new Set(parsed.error.issues.map((i) => String(i.path[0])))]
  if (names.length) throw new EnvError(`Missing or malformed environment variables: ${names.join(', ')}`)
  return parsed.data as z.infer<T>
}

export const envSchemas = { Shared, Web, Worker }

const once = <T>(make: () => T) => { let value: T | undefined; return () => (value ??= make()) }
export const sharedEnv = once(() => parseEnv(Shared, process.env))
export const webEnv = once(() => parseEnv(Web, process.env))
export const workerEnv = once(() => parseEnv(Worker, process.env))
