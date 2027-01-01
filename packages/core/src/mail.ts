import 'server-only'
import { sharedEnv } from './env.ts'
import { log } from './log.ts'

export interface Mail { to: string; subject: string; text: string }

export async function sendMail({ to, subject, text }: Mail): Promise<void> {
  const env = sharedEnv()
  if (env.APP_ENV !== 'local' && !env.RESEND_API_KEY) return log({ event: 'error', action: 'mail', code: 'NO_MAIL_SERVICE' })
  const signal = AbortSignal.timeout(10_000)
  // Locally every message lands in Mailpit, at http://127.0.0.1:54324.
  const res = env.APP_ENV === 'local'
    ? await fetch(`${env.MAILPIT_URL}/api/v1/send`, {
        method: 'POST', signal,
        body: JSON.stringify({ From: { Email: 'app@local.test' }, To: [{ Email: to }], Subject: subject, Text: text }),
      })
    : await fetch('https://api.resend.com/emails', {
        method: 'POST', signal,
        headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
        body: JSON.stringify({ from: env.MAIL_FROM, to: [to], subject, text }),
      })
  if (!res.ok) throw new Error(`Mail service answered ${res.status}`)
}

export const alertOwner = (subject: string, text: string) =>
  sendMail({ to: sharedEnv().OWNER_ALERT_EMAIL, subject, text })
