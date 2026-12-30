import { RightsUpdate, Story } from '@app/shared/schemas'
import { setRights } from '@app/core/stories'
import { idFrom, json, readJson, userRoute } from '@/lib/route'

export const PUT = userRoute('/stories/:id/rights', async (ctx) =>
  json(Story, await setRights(ctx.user, idFrom(ctx), (await readJson(ctx.req, RightsUpdate)).choice)))
