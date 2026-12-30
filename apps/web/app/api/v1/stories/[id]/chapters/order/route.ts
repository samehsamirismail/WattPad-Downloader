import { ChapterItem, ChapterOrder } from '@app/shared/schemas'
import { reorderChapters } from '@app/core/chapters'
import { idFrom, list, readJson, userRoute } from '@/lib/route'

export const PUT = userRoute('/stories/:id/chapters/order', async (ctx) =>
  list(ChapterItem, await reorderChapters(ctx.user, idFrom(ctx), (await readJson(ctx.req, ChapterOrder)).ids)))
