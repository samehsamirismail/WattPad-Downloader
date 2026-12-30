import { deleteAccount } from '@app/core/account'
import { done, userRoute } from '@/lib/route'

export const POST = userRoute('/me/delete', async ({ client, user }) => {
  await deleteAccount(client, user)
  return done()
}, { suspended: true })
