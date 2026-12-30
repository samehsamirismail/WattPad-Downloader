import { z } from 'zod'
import { ReportCreate } from '@app/shared/schemas'
import { createReport } from '@app/core/admin'
import { json, publicRoute, readJson } from '@/lib/route'

export const POST = publicRoute('/reports', async ({ req, visitor }) =>
  json(z.object({ reference: z.string() }), await createReport(await readJson(req, ReportCreate), visitor.ip), 201))
