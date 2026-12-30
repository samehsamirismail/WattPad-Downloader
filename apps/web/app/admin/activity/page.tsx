import type { Metadata } from 'next'
import { listActivity, listFailures } from '@app/core/admin'
import { JOB_ERROR_TEXT, type JobErrorCode } from '@app/shared/errors'
import { Main } from '@/components/shell'
import { PageTitle, When } from '@/components/ui/page'
import { pageAdmin } from '@/lib/page'
import css from '@/components/admin/admin.module.css'
import ui from '@/components/ui/ui.module.css'

export const metadata: Metadata = { title: 'Activity' }

export default async function Page() {
  const admin = await pageAdmin()
  const [failures, activity] = await Promise.all([listFailures(admin), listActivity(admin)])
  return (
    <Main width="wide"><div className="stack-loose">
      <PageTitle>Activity</PageTitle>
      <section className="stack-tight"><h2>Failed conversions</h2>
        {failures.length === 0 ? <p>Nothing to review</p> : <table className={ui.table}>
          <thead><tr><th scope="col">Category</th><th scope="col">Meaning</th><th scope="col" className={ui.num}>Last day</th><th scope="col" className={ui.num}>Last 30 days</th></tr></thead>
          <tbody>{failures.map((f) => <tr key={f.errorCode}><td data-label="Category">{f.errorCode}</td><td data-label="Meaning">{JOB_ERROR_TEXT[f.errorCode as JobErrorCode] ?? ''}</td>
            <td data-label="Last day" className={ui.num}>{f.lastDay}</td><td data-label="Last 30 days" className={ui.num}>{f.last30Days}</td></tr>)}</tbody></table>}
      </section>
      <section className="stack-tight"><h2>Admin activity</h2>
        {activity.length === 0 ? <p>Nothing to review</p> : <div className={css.scroll}><table className={ui.table}>
          <thead><tr><th scope="col">Time</th><th scope="col">Action</th><th scope="col">Target</th><th scope="col">Reason</th><th scope="col">Admin</th></tr></thead>
          <tbody>{activity.map((a) => <tr key={a.id}><td data-label="Time"><When at={a.createdAt} time /></td><td data-label="Action">{a.action.replaceAll('_', ' ')}</td>
            <td data-label="Target">{a.targetType} {a.targetId}</td><td data-label="Reason"><bdi>{a.reason}</bdi></td><td data-label="Admin">{a.adminId ?? 'Removed'}</td></tr>)}</tbody></table></div>}
      </section>
    </div></Main>
  )
}
