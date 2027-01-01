import 'server-only'
import { hmac } from './crypto.ts'
import { type Tx, db, sql } from './db.ts'
import { webEnv } from './env.ts'
import { AppError } from './errors.ts'

const MINUTE = 60
const HOUR = 3600
const DAY = 86_400

/** PRD 13.1. Change a limit here and nowhere else. */
export const RULES = {
  signInAccount: { max: 5, seconds: 15 * MINUTE },
  signInIp: { max: 20, seconds: 15 * MINUTE },
  sendMinute: { max: 1, seconds: MINUTE },
  sendHour: { max: 5, seconds: HOUR },
  sendIp: { max: 20, seconds: HOUR },
  wrongCode: { max: 5, seconds: 10 * MINUTE },
  codeAlive: { max: Infinity, seconds: 10 * MINUTE },
  convertHour: { max: 10, seconds: HOUR },
  convertDay: { max: 30, seconds: DAY },
  upload: { max: 30, seconds: HOUR },
  report: { max: 5, seconds: DAY },
  publicCover: { max: 600, seconds: MINUTE }, // one page of stories shows many covers
  general: { max: 100, seconds: MINUTE },
} as const
export type Rule = keyof typeof RULES

const keyFor = (rule: Rule, subject: string) => hmac(webEnv().HASH_KEY, `${rule}:${subject}`)
type Db = Tx | ReturnType<typeof db>

/** Counts one use and says when the window ends. The window starts at the first use. */
export async function count(rule: Rule, subject: string, on: Db = db()): Promise<{ count: number; until: Date }> {
  const { rows } = await sql<{ count: number; until: Date }>`
    insert into app.rate_limits as r (key, window_end)
    values (${keyFor(rule, subject)}, now() + ${RULES[rule].seconds} * interval '1 second')
    on conflict (key) do update set
      count = case when r.window_end <= now() then 1 else r.count + 1 end,
      window_start = case when r.window_end <= now() then now() else r.window_start end,
      window_end = case when r.window_end <= now() then excluded.window_end else r.window_end end
    returning count, window_end as until`.execute(on)
  return rows[0]!
}

/** Counts one use and refuses it when the limit has been passed (SEC8). */
export async function checkLimit(rule: Rule, subject: string, on: Db = db(), details?: unknown): Promise<void> {
  const used = await count(rule, subject, on)
  if (used.count > RULES[rule].max) throw new AppError('RATE_LIMITED', { retryAt: used.until, details })
}

/** Takes back a counted use that turned out fine, such as a correct password. */
export async function refund(rule: Rule, subject: string): Promise<void> {
  await db().updateTable('rate_limits').set({ count: sql`greatest(count - 1, 0)` })
    .where('key', '=', keyFor(rule, subject)).execute()
}

export async function clear(rule: Rule, subject: string): Promise<void> {
  await db().deleteFrom('rate_limits').where('key', '=', keyFor(rule, subject)).execute()
}

export async function peek(rule: Rule, subject: string): Promise<{ count: number; until: Date } | null> {
  const row = await db().selectFrom('rate_limits').select(['count', 'window_end as until'])
    .where('key', '=', keyFor(rule, subject)).where('window_end', '>', sql<Date>`now()`).executeTakeFirst()
  return row ?? null
}

/** When this address may receive its next code. */
export async function nextSend(address: string): Promise<Date> {
  const [minute, hour] = await Promise.all([peek('sendMinute', address), peek('sendHour', address)])
  if (hour && hour.count >= RULES.sendHour.max) return hour.until
  return minute?.until ?? new Date()
}
