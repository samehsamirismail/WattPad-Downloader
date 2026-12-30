import { UserStatus } from '@app/shared/schemas'
import { setUserStatus } from '@app/core/admin'
import { adminRoute, done, idFrom, readJson } from '@/lib/route'

export const POST = adminRoute('/admin/users/:id/status', async (ctx) => {
  const { status, reason } = await readJson(ctx.req, UserStatus)
  await setUserStatus(ctx.user, idFrom(ctx), status, reason)
  return done()
})
