import { PasswordUpdate } from '@app/shared/schemas'
import { updatePassword } from '@app/core/auth'
import { done, readJson, userRoute } from '@/lib/route'

export const POST = userRoute('/auth/password/update', async ({ req, client, user }) => {
  await updatePassword(client, user, (await readJson(req, PasswordUpdate)).password)
  return done()
}, { suspended: true })
