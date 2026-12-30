import { MfaVerify } from '@app/shared/schemas'
import { verifyMfa } from '@app/core/auth'
import { requireAdminRole } from '@app/core/guard'
import { done, publicRoute, readJson } from '@/lib/route'

export const POST = publicRoute('/auth/mfa/verify', async ({ req, client }) => {
  const user = await requireAdminRole(client)
  const { factorId, code } = await readJson(req, MfaVerify)
  await verifyMfa(client, user, factorId, code)
  return done()
})
