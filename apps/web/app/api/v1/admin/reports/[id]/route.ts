import { ReportDetail, ReportUpdate } from '@app/shared/schemas'
import { getReport, updateReport } from '@app/core/admin'
import { adminRoute, idFrom, json, readJson } from '@/lib/route'

export const GET = adminRoute('/admin/reports/:id', async (ctx) => json(ReportDetail, await getReport(ctx.user, idFrom(ctx))))

export const PATCH = adminRoute('/admin/reports/:id', async (ctx) =>
  json(ReportDetail, await updateReport(ctx.user, idFrom(ctx), await readJson(ctx.req, ReportUpdate))))
