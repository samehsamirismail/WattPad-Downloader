import { Conversion, ConversionRequest } from '@app/shared/schemas'
import { listConversions, startConversion } from '@app/core/conversions'
import { idFrom, json, list, readJson, userRoute } from '@/lib/route'

export const GET = userRoute('/stories/:id/conversions', async (ctx) =>
  list(Conversion, await listConversions(ctx.user, idFrom(ctx))))

export const POST = userRoute('/stories/:id/conversions', async (ctx) =>
  json(Conversion, await startConversion(ctx.user, idFrom(ctx), await readJson(ctx.req, ConversionRequest, 2_000)), 202))
