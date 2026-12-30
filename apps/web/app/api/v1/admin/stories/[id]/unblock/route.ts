import { Reason } from '@app/shared/schemas'
import { setStoryBlock } from '@app/core/admin'
import { adminRoute, done, idFrom, readJson } from '@/lib/route'

export const POST = adminRoute('/admin/stories/:id/unblock', async (ctx) => {
  await setStoryBlock(ctx.user, idFrom(ctx), false, (await readJson(ctx.req, Reason)).reason)
  return done()
})
