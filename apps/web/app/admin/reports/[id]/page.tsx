import type { Metadata } from 'next'
import { getReport } from '@app/core/admin'
import { Report } from '@/components/admin/report'
import { Main } from '@/components/shell'
import { orNotFound, pageAdmin } from '@/lib/page'

export const metadata: Metadata = { title: 'Report' }

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const admin = await pageAdmin()
  const report = await orNotFound((await params).id, (id) => getReport(admin, id))
  return <Main width="wide"><Report report={report} /></Main>
}
