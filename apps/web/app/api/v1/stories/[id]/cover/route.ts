import { MAX_COVER_BYTES } from '@app/shared/limits'
import { Story } from '@app/shared/schemas'
import { openCover, removeCover, setCover } from '@app/core/stories'
import { idFrom, json, readFile, userRoute } from '@/lib/route'

export const GET = userRoute('/stories/:id/cover', async (ctx) =>
  new Response(await openCover(ctx.user, idFrom(ctx)), { headers: { 'Content-Type': 'image/jpeg' } }))

export const PUT = userRoute('/stories/:id/cover', async (ctx) => {
  const id = idFrom(ctx)
  const { bytes } = await readFile(ctx.req, MAX_COVER_BYTES)
  return json(Story, await setCover(ctx.user, id, bytes))
})

export const DELETE = userRoute('/stories/:id/cover', async (ctx) => json(Story, await removeCover(ctx.user, idFrom(ctx))))
