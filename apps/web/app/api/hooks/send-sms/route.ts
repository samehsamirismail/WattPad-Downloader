import { z } from 'zod'
import { AppError } from '@app/core/errors'
import { describeError, log } from '@app/core/log'
import { deliverCode, verifyHook } from '@app/core/sms'
import { readBody } from '@/lib/route'

const Payload = z.object({ user: z.object({ phone: z.string().optional(), new_phone: z.string().optional() }), sms: z.object({ otp: z.string(), phone: z.string().optional() }) })
const refuse = (status: number, message: string) => Response.json({ error: { http_code: status, message } }, { status })

/** Supabase Auth calls this to send a code by text message. The code is never logged. */
export async function POST(req: Request) {
  const body = (await readBody(req, 100_000)).toString('utf8')
  if (!verifyHook(req.headers, body)) {
    log({ event: 'security', action: 'bad_hook_signature' })
    return refuse(401, 'Bad signature')
  }
  try {
    const { user, sms } = Payload.parse(JSON.parse(body))
    // When a number changes, the code belongs to the new one.
    await deliverCode(sms.phone || user.new_phone || user.phone || '', sms.otp)
    return Response.json({})
  } catch (e) {
    if (!(e instanceof AppError)) log({ event: 'error', action: 'send_sms', error: describeError(e) })
    return refuse(e instanceof AppError ? 429 : 500, 'Message not sent')
  }
}
