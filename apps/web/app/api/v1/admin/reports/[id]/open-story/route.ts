import { OpenedStory, Reason } from '@app/shared/schemas'
import { openStory } from '@app/core/admin'
import { adminRoute, idFrom, json, readJson } from '@/lib/route'

export const POST = adminRoute('/admin/reports/:id/open-story', async (ctx) =>
  json(OpenedStory, await openStory(ctx.user, idFrom(ctx), (await readJson(ctx.req, Reason)).reason)))
