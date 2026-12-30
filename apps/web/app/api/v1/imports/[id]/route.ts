import { ImportView } from '@app/shared/schemas'
import { cancelImport, getImport } from '@app/core/imports'
import { done, idFrom, json, userRoute } from '@/lib/route'

export const GET = userRoute('/imports/:id', async (ctx) => json(ImportView, await getImport(ctx.user, idFrom(ctx))))

export const DELETE = userRoute('/imports/:id', async (ctx) => {
  await cancelImport(ctx.user, idFrom(ctx))
  return done()
})
