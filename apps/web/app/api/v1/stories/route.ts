import { LibraryQuery, Story, StoryCreate, StoryList } from '@app/shared/schemas'
import { createStory, listStories } from '@app/core/stories'
import { json, readJson, userRoute } from '@/lib/route'

export const GET = userRoute('/stories', async ({ req, user }) => {
  const query = LibraryQuery.parse(Object.fromEntries(new URL(req.url).searchParams))
  return json(StoryList, await listStories(user, query))
})

export const POST = userRoute('/stories', async ({ req, user }) =>
  json(Story, await createStory(user, await readJson(req, StoryCreate)), 201))
