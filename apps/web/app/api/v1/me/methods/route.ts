import { AddMethod } from '@app/shared/schemas'
import { addPassword } from '@app/core/auth'
import { done, readJson, userRoute } from '@/lib/route'

/** Adds email and password. Facebook and Apple are added through /auth/oauth/start, a number through /me/contact. */
export const POST = userRoute('/me/methods', async ({ req, client, user }) => {
  await addPassword(client, user, (await readJson(req, AddMethod)).password)
  return done()
})
