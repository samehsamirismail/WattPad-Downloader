'use client'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { FindStory, ReportUpdate, type FoundStory, type OpenedStory, type ReportDetail } from '@app/shared/schemas'
import { REPORT_STATUS } from '@/lib/report-status'
import { useForm } from '@/lib/use-form'
import { FormError, FormSummary } from '../form-errors.tsx'
import { Button, Name, Status } from '../ui/basic.tsx'
import { RadioGroup, TextArea, TextField } from '../ui/fields.tsx'
import { Dialog, DialogActions, useToast } from '../ui/overlay.tsx'
import { PageTitle, When } from '../ui/page.tsx'
import { adminApi } from './idle.tsx'
import { ReasonDialog } from './reason-dialog.tsx'
import css from './admin.module.css'

type Open = 'find' | 'view' | 'block' | null

export function Report({ report: r }: { report: ReportDetail }) {
  const router = useRouter()
  const toast = useToast()
  const [open, setOpen] = useState<Open>(null)
  const [reading, setReading] = useState<OpenedStory | null>(null)
  const form = useForm(ReportUpdate, { status: r.status, decision: r.decision ?? '', storyId: r.storyId }, async (v) => {
    await adminApi('PATCH', `/admin/reports/${r.id}`, v)
    toast('Report saved'); router.refresh()
  })
  const link = async (storyId: string) => {
    // Linking saves at once, because a story can only be opened from a report that names it.
    await adminApi('PATCH', `/admin/reports/${r.id}`, { status: r.status === 'new' ? 'reviewing' : r.status, decision: r.decision ?? '', storyId })
    form.set('storyId', storyId)
    setOpen(null); toast('Story linked'); router.refresh()
  }
  const story = r.story
  const closed = r.status === 'closed'
  return (
    <div className="stack">
      <Link href="/admin/reports">All reports</Link>
      <PageTitle>{`Report ${r.reference}`}</PageTitle>
      <div className={css.columns}>
        <section className="stack">
          <h2>Claim</h2>
          <dl className={css.facts}>
            <dt>Received</dt><dd><When at={r.createdAt} time /></dd><dt>Reporter</dt><dd><Name>{r.reporterName}</Name></dd>
            <dt>Email</dt><dd><a href={`mailto:${r.reporterEmail}`}>{r.reporterEmail}</a></dd><dt>Status</dt><dd>{REPORT_STATUS[r.status]}</dd>
          </dl>
          <p className={css.claim} dir="auto">{r.description}</p>
          <h2>Story</h2>
          {story ? <>
            <dl className={css.facts}><dt>Title</dt><dd><Name>{story.title}</Name></dd><dt>Owner</dt><dd><Link href={`/admin/users?q=${story.ownerId}`}>{story.ownerId}</Link></dd>
              {story.blockedAt && <><dt>Blocked</dt><dd><When at={story.blockedAt} time />. {story.blockedReason}</dd></>}</dl>
            {story.blockedAt && <div><Status is="blocked" /></div>}
          </> : <p>No story is linked to this report yet.</p>}
          <div className="bar">
            {!closed && <Button onClick={() => setOpen('find')}>{story ? 'Link another story' : 'Find the story'}</Button>}
            {story && !closed && <Button onClick={() => setOpen('view')}>View story</Button>}
            {story && <Button look={story.blockedAt ? 'secondary' : 'destructive'} onClick={() => setOpen('block')}>{story.blockedAt ? 'Unblock story' : 'Block story'}</Button>}
          </div>
        </section>
        <form className="stack" noValidate onSubmit={(e) => void form.submit(e)}>
          <h2>Decision</h2>
          <FormSummary form={form} />
          <RadioGroup legend="Status" name="status" value={form.values.status} onChange={(s) => form.set('status', s)}
            options={(['new', 'reviewing', 'closed'] as const).map((value) => ({ value, label: REPORT_STATUS[value] }))} />
          <TextArea label="Decision" dir="auto" max={5000} help="Needed before you close the report." {...form.text('decision')} />
          {r.decidedAt && <p className="soft">Decided <When at={r.decidedAt} time /></p>}
          <FormError form={form} />
          <div><Button submit look="primary" busy={form.busy && 'Saving'}>Save report</Button></div>
        </form>
      </div>
      {open === 'find' && <FindDialog report={r.id} onClose={() => setOpen(null)} onLink={link} />}
      {open === 'view' && <ReasonDialog title="View story" confirm="View story" onClose={() => setOpen(null)}
        onConfirm={async (reason) => { setReading(await adminApi<OpenedStory>('POST', `/admin/reports/${r.id}/open-story`, { reason })); setOpen(null) }}>
        This view is logged with your name, the time and your reason.</ReasonDialog>}
      {open === 'block' && story && <ReasonDialog title={story.blockedAt ? 'Unblock this story?' : 'Block this story?'} confirm={story.blockedAt ? 'Unblock story' : 'Block story'} destructive={!story.blockedAt} onClose={() => setOpen(null)}
        onConfirm={async (reason) => {
          await adminApi('POST', `/admin/stories/${story.id}/${story.blockedAt ? 'unblock' : 'block'}`, { reason })
          setOpen(null); toast(story.blockedAt ? 'Story unblocked' : 'Story blocked'); router.refresh()
        }}>{story.blockedAt ? 'The owner can convert and download it again.' : "The owner can't convert or download it, and sees the reason you write here."}</ReasonDialog>}
      {reading && <Dialog wide title={reading.title} onClose={() => setReading(null)}>
        <p>By <Name>{reading.authorName}</Name>. Read only.</p>
        <div className={css.story} tabIndex={0} role="group" aria-label="Story text" lang={reading.language} dir={reading.language === 'ar' ? 'rtl' : 'ltr'}>
          {/* Chapters hold only the few tags the server lets through when it saves them (SEC7). */}
          {reading.chapters.map((c) => <section key={c.id} className="story-body"><h3 className="story-item">{c.title}</h3><div dangerouslySetInnerHTML={{ __html: c.html }} /></section>)}
        </div>
        <DialogActions><Button autoFocus onClick={() => setReading(null)}>Close</Button></DialogActions>
      </Dialog>}
    </div>
  )
}

function FindDialog({ report, onClose, onLink }: { report: string; onClose: () => void; onLink: (id: string) => Promise<void> }) {
  const [found, setFound] = useState<FoundStory[] | null>(null)
  const form = useForm(FindStory, { q: '', reason: '' }, async (v) => {
    setFound((await adminApi<{ items: FoundStory[] }>('POST', `/admin/reports/${report}/find-story`, v)).items)
  })
  return (
    <Dialog wide title="Find the story" onClose={onClose}>
      <form className="stack" noValidate onSubmit={(e) => void form.submit(e)}>
        <p>Search by story title. The search is logged.</p>
        <TextField label="Search" dir="auto" autoFocus {...form.text('q')} />
        <TextArea label="Reason" max={1000} {...form.text('reason')} />
        <FormError form={form} />
        <DialogActions><Button onClick={onClose}>Cancel</Button><Button submit look="primary" busy={form.busy && 'Searching'}>Search</Button></DialogActions>
      </form>
      <div role="status">{found?.length === 0 && 'No stories match.'}</div>
      {found && found.length > 0 && <ul>{found.map((s) => <li key={s.id} className={css.choice}>
        <span><Name>{s.title}</Name>, by <Name>{s.authorName}</Name><br /><span className="small soft">Added <When at={s.createdAt} /></span></span>
        <Button aria-label={`Link ${s.title}`} onClick={() => void onLink(s.id).catch(form.setError)}>Link</Button></li>)}</ul>}
    </Dialog>
  )
}
