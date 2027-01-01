import { z } from 'zod'
import { Id, QuickStart } from '@app/shared/schemas'
import { quickStart } from '@app/core/stories'
import { json, readJson, userRoute } from '@/lib/route'

export const POST = userRoute('/stories/quick', async (ctx) =>
  json(z.object({ storyId: Id, chapterId: Id }), await quickStart(ctx.user, await readJson(ctx.req, QuickStart)), 201))
