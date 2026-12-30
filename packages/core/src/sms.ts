import 'server-only'
import { createHmac } from 'node:crypto'
import { sameText } from './crypto.ts'
import { db, sql } from './db.ts'
import { webEnv } from './env.ts'
import { AppError } from './errors.ts'
import { alertOwner, sendMail } from './mail.ts'

export const smsEnabled = () => webEnv().SMS_PROVIDER !== 'off'

/** Refuses early, before Supabase makes a code, when a text could not be sent anyway. */
export async function assertSmsPossible(to: string): Promise<void> {
  const env = webEnv()
  if (!smsEnabled() || !env.SMS_COUNTRIES.some((c) => to.startsWith(c))) throw new AppError('SMS_PAUSED')
  const today = await db().selectFrom('sms_usage').select('sent').where('day', '=', sql<Date>`current_date`).executeTakeFirst()
  if ((today?.sent ?? 0) >= env.SMS_DAILY_CAP) throw new AppError('SMS_PAUSED')
}

/** The one place that knows the SMS provider. Add the chosen provider's request here (ARCHITECTURE 18, point 2). */
async function sendSms(to: string, text: string): Promise<void> {
  if (webEnv().SMS_PROVIDER === 'test') {
    // The test sender delivers texts as emails, for example to 966500000000@sms.test.
    return sendMail({ to: `${to.replace('+', '')}@sms.test`, subject: 'Text message', text })
  }
  throw new AppError('SMS_PAUSED')
}

/** Checks the Standard Webhooks signature that Supabase Auth puts on its hook calls. */
export function verifyHook(headers: Headers, body: string): boolean {
  const secret = webEnv().SMS_HOOK_SECRET?.replace('v1,whsec_', '')
  const id = headers.get('webhook-id')
  const time = headers.get('webhook-timestamp')
  if (!secret || !id || !time || Math.abs(Date.now() / 1000 - Number(time)) > 300) return false
  const expected = createHmac('sha256', Buffer.from(secret, 'base64')).update(`${id}.${time}.${body}`).digest('base64')
  return (headers.get('webhook-signature') ?? '').split(' ').some((s) => sameText(s, `v1,${expected}`))
}

/** Counts the text against the daily cap, then sends it (PRD 13.1). */
export async function deliverCode(phone: string, code: string): Promise<void> {
  const to = phone.startsWith('+') ? phone : `+${phone}`
  await assertSmsPossible(to)
  const { rows } = await sql<{ sent: number; cap_alerted: boolean }>`
    insert into app.sms_usage as u (day, sent) values (current_date, 1)
    on conflict (day) do update set sent = u.sent + 1 returning sent, cap_alerted`.execute(db())
  const cap = webEnv().SMS_DAILY_CAP
  if (rows[0]!.sent >= cap && !rows[0]!.cap_alerted) {
    await db().updateTable('sms_usage').set({ cap_alerted: true }).where('day', '=', sql<Date>`current_date`).execute()
    await alertOwner('SMS cap reached', `Today's cap of ${cap} text messages has been reached. SMS sign-in is paused until tomorrow (UTC).`)
      .catch(() => {})
  }
  if (rows[0]!.sent > cap) throw new AppError('SMS_PAUSED')
  await sendSms(to, `Your code is ${code}. It expires in 10 minutes.`)
}
