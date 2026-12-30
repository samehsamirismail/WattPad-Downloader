import { ReportItem, ReportQuery } from '@app/shared/schemas'
import { listReports } from '@app/core/admin'
import { adminRoute, list } from '@/lib/route'

export const GET = adminRoute('/admin/reports', async ({ req, user }) => {
  const { status } = ReportQuery.parse(Object.fromEntries(new URL(req.url).searchParams))
  return list(ReportItem, await listReports(user, status))
})
