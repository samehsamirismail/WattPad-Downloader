import { CodeSend } from '@app/shared/schemas'
import { sendCode, sendConfirmCode } from '@app/core/auth'
import { requireUser } from '@app/core/guard'
import { done, publicRoute, readJson } from '@/lib/route'

export const POST = publicRoute('/auth/code/send', async ({ req, client, visitor }) => {
  const body = await readJson(req, CodeSend)
  if (body.purpose === 'confirm') await sendConfirmCode(await requireUser(client, { suspended: true }), visitor)
  else await sendCode(body, visitor)
  return done()
})
