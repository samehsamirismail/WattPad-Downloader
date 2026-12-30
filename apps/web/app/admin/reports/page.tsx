import type { Metadata } from 'next'
import Link from 'next/link'
import { listReports } from '@app/core/admin'
import { ReportStatus } from '@app/shared/schemas'
import { Main } from '@/components/shell'
import { EmptyState } from '@/components/ui/basic'
import { PageTitle, When } from '@/components/ui/page'
import { pageAdmin } from '@/lib/page'
import { REPORT_STATUS } from '@/lib/report-status'
import css from '@/components/admin/admin.module.css'
import ui from '@/components/ui/ui.module.css'

export const metadata: Metadata = { title: 'Reports' }

export default async function Page({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const admin = await pageAdmin()
  const status = ReportStatus.safeParse((await searchParams).status).data
  const reports = await listReports(admin, status)
  return (
    <Main width="wide"><div className="stack">
      <PageTitle>Reports</PageTitle>
      <nav className={css.filter} aria-label="Filter by status">
        <Link href="/admin/reports" aria-current={!status ? 'page' : undefined}>All</Link>
        {ReportStatus.options.map((s) => <Link key={s} href={`/admin/reports?status=${s}`} aria-current={status === s ? 'page' : undefined}>{REPORT_STATUS[s]}</Link>)}
      </nav>
      {reports.length === 0 ? <EmptyState title="Nothing to review" /> : (
        <table className={ui.table}>
          <thead><tr><th scope="col">Reference</th><th scope="col">Received</th><th scope="col">Reporter</th><th scope="col">Story</th><th scope="col">Status</th></tr></thead>
          <tbody>{reports.map((r) => <tr key={r.id}>
            <td data-label="Reference"><Link href={`/admin/reports/${r.id}`}>{r.reference}</Link></td><td data-label="Received"><When at={r.createdAt} time /></td>
            <td data-label="Reporter"><bdi>{r.reporterName}</bdi></td><td data-label="Story">{r.storyId ? 'Linked' : 'Not linked'}</td><td data-label="Status">{REPORT_STATUS[r.status]}</td>
          </tr>)}</tbody>
        </table>)}
    </div></Main>
  )
}
