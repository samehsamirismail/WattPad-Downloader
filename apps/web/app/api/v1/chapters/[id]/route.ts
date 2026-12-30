import { Chapter, ChapterUpdate } from '@app/shared/schemas'
import { deleteChapter, getChapter, updateChapter } from '@app/core/chapters'
import { done, idFrom, json, readJson, userRoute } from '@/lib/route'

export const GET = userRoute('/chapters/:id', async (ctx) => json(Chapter, await getChapter(ctx.user, idFrom(ctx))))

export const PATCH = userRoute('/chapters/:id', async (ctx) =>
  json(Chapter, await updateChapter(ctx.user, idFrom(ctx), await readJson(ctx.req, ChapterUpdate, 2_000_000))))

export const DELETE = userRoute('/chapters/:id', async (ctx) => {
  await deleteChapter(ctx.user, idFrom(ctx))
  return done()
})
