import { Conversion } from '@app/shared/schemas'
import { getConversion } from '@app/core/conversions'
import { idFrom, json, userRoute } from '@/lib/route'

export const GET = userRoute('/conversions/:id', async (ctx) => json(Conversion, await getConversion(ctx.user, idFrom(ctx))))
