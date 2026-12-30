import { CodeVerify } from '@app/shared/schemas'
import { confirmWithCode, verifyContact, verifyPhone, verifyReset, verifySignUp } from '@app/core/auth'
import { requireUser } from '@app/core/guard'
import { nextStep, publicRoute, readJson } from '@/lib/route'

export const POST = publicRoute('/auth/code/verify', async ({ req, client, visitor }) => {
  const body = await readJson(req, CodeVerify)
  switch (body.purpose) {
    case 'sign_up': return nextStep(await verifySignUp(client, body.email, body.code, body.password, visitor))
    case 'reset': return nextStep(await verifyReset(client, body.email, body.code, visitor))
    case 'phone': return nextStep(await verifyPhone(client, body.phone, body.code, visitor))
    case 'contact':
      await verifyContact(client, await requireUser(client, { unfinished: true }), body.contact, body.code)
      return nextStep('done')
    case 'confirm':
      await confirmWithCode(await requireUser(client, { suspended: true }), body.code, visitor)
      return nextStep('done')
  }
})
