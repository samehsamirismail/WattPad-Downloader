import { Chapter, ChapterCreate, ChapterItem } from '@app/shared/schemas'
import { createChapter, listChapters } from '@app/core/chapters'
import { idFrom, json, list, readJson, userRoute } from '@/lib/route'

export const GET = userRoute('/stories/:id/chapters', async (ctx) =>
  list(ChapterItem, await listChapters(ctx.user, idFrom(ctx))))

export const POST = userRoute('/stories/:id/chapters', async (ctx) => {
  const { title, html } = await readJson(ctx.req, ChapterCreate, 2_000_000)
  return json(Chapter, await createChapter(ctx.user, idFrom(ctx), title, html), 201)
})
