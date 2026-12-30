import { ExportView } from '@app/shared/schemas'
import { latestExport, requestExport } from '@app/core/account'
import { json, userRoute } from '@/lib/route'

export const GET = userRoute('/me/export', async ({ user }) =>
  json(ExportView.nullable(), await latestExport(user)), { suspended: true })

export const POST = userRoute('/me/export', async ({ user }) =>
  json(ExportView, await requestExport(user), 202), { suspended: true })
