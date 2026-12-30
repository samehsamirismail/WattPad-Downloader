import { endSessions } from '@app/core/auth'
import { done, userRoute } from '@/lib/route'

export const POST = userRoute('/auth/sign-out', async ({ client, user }) => {
  await endSessions(client, user, 'this')
  return done()
}, { unfinished: true, suspended: true })
