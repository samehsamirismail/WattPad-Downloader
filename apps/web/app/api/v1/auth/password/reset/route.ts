import { PasswordReset } from '@app/shared/schemas'
import { startReset } from '@app/core/auth'
import { done, publicRoute, readJson } from '@/lib/route'

export const POST = publicRoute('/auth/password/reset', async ({ req, visitor }) => {
  await startReset((await readJson(req, PasswordReset)).email, visitor)
  return done()
})
