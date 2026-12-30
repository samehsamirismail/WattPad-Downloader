import { ConfirmPassword } from '@app/shared/schemas'
import { confirmWithPassword } from '@app/core/auth'
import { done, readJson, userRoute } from '@/lib/route'

/** Proves it is still the same person before a sensitive change (ARCHITECTURE 10.2). */
export const POST = userRoute('/auth/confirm', async ({ req, user, visitor }) => {
  await confirmWithPassword(user, (await readJson(req, ConfirmPassword)).password, visitor)
  return done()
}, { suspended: true })
