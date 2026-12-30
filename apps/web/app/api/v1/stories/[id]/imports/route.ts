import { MAX_UPLOAD_BYTES } from '@app/shared/limits'
import { ImportView } from '@app/shared/schemas'
import { startImport } from '@app/core/imports'
import { idFrom, json, readFile, userRoute } from '@/lib/route'

export const POST = userRoute('/stories/:id/imports', async (ctx) => {
  const id = idFrom(ctx)
  const { name, bytes } = await readFile(ctx.req, MAX_UPLOAD_BYTES)
  return json(ImportView, await startImport(ctx.user, id, name, bytes), 202)
})
