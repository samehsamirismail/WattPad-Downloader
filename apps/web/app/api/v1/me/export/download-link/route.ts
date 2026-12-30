import { DownloadLink } from '@app/shared/schemas'
import { latestExport } from '@app/core/account'
import { makeDownloadLink } from '@app/core/conversions'
import { AppError } from '@app/core/errors'
import { json, userRoute } from '@/lib/route'

export const POST = userRoute('/me/export/download-link', async ({ user }) => {
  const copy = await latestExport(user)
  if (!copy) throw new AppError('NOT_FOUND')
  return json(DownloadLink, await makeDownloadLink(user, copy.id))
}, { suspended: true })
