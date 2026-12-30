import { removeMethod } from '@app/core/auth'
import { done, idFrom, userRoute } from '@/lib/route'

export const DELETE = userRoute('/me/methods/:id', async (ctx) => {
  await removeMethod(ctx.client, ctx.user, idFrom(ctx))
  return done()
})
