import { AdminUser, UserQuery } from '@app/shared/schemas'
import { findUser } from '@app/core/admin'
import { adminRoute, list } from '@/lib/route'

export const GET = adminRoute('/admin/users', async ({ req, user }) => {
  const { q } = UserQuery.parse(Object.fromEntries(new URL(req.url).searchParams))
  return list(AdminUser, await findUser(user, q))
})
