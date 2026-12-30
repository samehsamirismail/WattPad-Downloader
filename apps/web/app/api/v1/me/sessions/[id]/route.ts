import { endSession } from '@app/core/auth'
import { done, idFrom, userRoute } from '@/lib/route'

export const DELETE = userRoute('/me/sessions/:id', async (ctx) => {
  await endSession(ctx.user, idFrom(ctx))
  return done()
})
