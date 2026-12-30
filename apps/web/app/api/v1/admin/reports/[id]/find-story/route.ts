import { FindStory, FoundStory } from '@app/shared/schemas'
import { findStory } from '@app/core/admin'
import { adminRoute, idFrom, list, readJson } from '@/lib/route'

export const POST = adminRoute('/admin/reports/:id/find-story', async (ctx) => {
  const { q, reason } = await readJson(ctx.req, FindStory)
  return list(FoundStory, await findStory(ctx.user, idFrom(ctx), q, reason))
})
