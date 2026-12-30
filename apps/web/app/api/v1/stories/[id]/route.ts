import { Story, StoryUpdate } from '@app/shared/schemas'
import { deleteStory, getStory, updateStory } from '@app/core/stories'
import { done, idFrom, json, readJson, userRoute } from '@/lib/route'

export const GET = userRoute('/stories/:id', async (ctx) => json(Story, await getStory(ctx.user, idFrom(ctx))))

export const PATCH = userRoute('/stories/:id', async (ctx) =>
  json(Story, await updateStory(ctx.user, idFrom(ctx), await readJson(ctx.req, StoryUpdate))))

export const DELETE = userRoute('/stories/:id', async (ctx) => {
  await deleteStory(ctx.user, idFrom(ctx))
  return done()
})
