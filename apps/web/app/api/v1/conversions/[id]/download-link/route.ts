import { DownloadLink } from '@app/shared/schemas'
import { makeDownloadLink } from '@app/core/conversions'
import { idFrom, json, userRoute } from '@/lib/route'

export const POST = userRoute('/conversions/:id/download-link', async (ctx) =>
  json(DownloadLink, await makeDownloadLink(ctx.user, idFrom(ctx))))
