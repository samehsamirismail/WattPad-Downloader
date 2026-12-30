import { ContactChange } from '@app/shared/schemas'
import { startContactChange } from '@app/core/auth'
import { done, readJson, userRoute } from '@/lib/route'

export const POST = userRoute('/me/contact', async ({ req, client, user, visitor }) => {
  await startContactChange(client, user, await readJson(req, ContactChange), visitor)
  return done()
}, { unfinished: true })
