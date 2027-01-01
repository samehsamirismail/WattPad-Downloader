import { Story } from '@app/shared/schemas'
import { publishStory, unpublishStory } from '@app/core/stories'
import { idFrom, json, userRoute } from '@/lib/route'

export const PUT = userRoute('/stories/:id/publication', async (ctx) => json(Story, await publishStory(ctx.user, idFrom(ctx))))
export const DELETE = userRoute('/stories/:id/publication', async (ctx) => json(Story, await unpublishStory(ctx.user, idFrom(ctx))))
