import { SessionItem } from '@app/shared/schemas'
import { listSessions } from '@app/core/account'
import { endSessions } from '@app/core/auth'
import { done, list, userRoute } from '@/lib/route'

export const GET = userRoute('/me/sessions', async ({ user }) => list(SessionItem, await listSessions(user)))

export const DELETE = userRoute('/me/sessions', async ({ client, user }) => {
  await endSessions(client, user, 'all')
  return done()
})
