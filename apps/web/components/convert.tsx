'use client'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { api, ApiError } from '@app/shared/api-client'
import { JOB_ERROR_TEXT, type JobErrorCode } from '@app/shared/errors'
import type { Conversion, ConversionRequest, Story } from '@app/shared/schemas'
import { download } from '@/lib/download'
import { unwatchConversion, watchConversion } from './conversion-watcher.tsx'
import { RightsField, type Rights } from './rights.tsx'
import { Button, ButtonLink, Cover, coverSrc, cx, EmptyState, Name, Notice, Status } from './ui/basic.tsx'
import { RadioGroup } from './ui/fields.tsx'
import { Announce, ErrorNotice, When } from './ui/page.tsx'
import ui from './ui/ui.module.css'
import css from './story.module.css'

type Pdf = Extract<ConversionRequest, { format: 'pdf' }>
const running = (c: Conversion) => c.status === 'waiting' || c.status === 'converting'
const sameOptions = (a: ConversionRequest, b: ConversionRequest) =>
  a.format === b.format && (a.format === 'epub' || (a.page === (b as Pdf).page && a.size === (b as Pdf).size))
const nameOf = (o: ConversionRequest) => (o.format === 'epub' ? 'EPUB' : `PDF, ${o.page}, ${o.size} text`)
const fileSize = (n: number) => (n < 1_000_000 ? `${Math.max(1, Math.round(n / 1000))} KB` : `${(n / 1_000_000).toFixed(1)} MB`)

export function Convert({ story, first }: { story: Story; first: Conversion[] }) {
  const router = useRouter()
  const client = useQueryClient()
  const key = ['conversions', story.id]
  const [format, setFormat] = useState<'epub' | 'pdf' | null>(null)
  const [page, setPage] = useState<Pdf['page']>('A4')
  const [size, setSize] = useState<Pdf['size']>('medium')
  const [rights, setRights] = useState<Rights | null>(story.rights?.choice ?? null)
  const [problem, setProblem] = useState<{ rights?: string; format?: string }>({})
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const [spoken, setSpoken] = useState('')
  const [focus, setFocus] = useState<string | null>(null)
  const started = useRef(0)

  const query = useQuery({
    queryKey: key, queryFn: () => api<{ items: Conversion[] }>('GET', `/stories/${story.id}/conversions`),
    initialData: { items: first }, refetchOnMount: 'always',
    // Every 2 seconds at first and every 10 after a minute, only while something runs (ARCHITECTURE 11).
    refetchInterval: (q) => (q.state.data?.items.some(running) ? (Date.now() - started.current > 60_000 ? 10_000 : 2000) : false),
  })
  const items = query.data.items
  const before = useRef(items)
  useEffect(() => {
    for (const c of items) {
      if (!running(c)) unwatchConversion(c.id) // seen here, so no message elsewhere
      const old = before.current.find((x) => x.id === c.id)
      if (old && running(old) && !running(c)) {
        setSpoken(c.status === 'ready' ? `${nameOf(c.options)} is ready` : `${nameOf(c.options)} failed`)  
      }
    }
    before.current = items
  }, [items])
  useEffect(() => { if (focus) document.getElementById(`file-${focus}`)?.focus() }, [focus])

  const options: ConversionRequest | null = format === 'pdf' ? { format, page, size } : format && { format }
  const active = options && items.find((c) => running(c) && sameOptions(c.options, options))

  const start = async (wanted: ConversionRequest) => {
    if (busy) return
    setBusy(true); setError(null)
    try {
      if (!story.rightsLocked && rights && rights !== story.rights?.choice) await api('PUT', `/stories/${story.id}/rights`, { choice: rights })
      const made = await api<Conversion>('POST', `/stories/${story.id}/conversions`, wanted)
      started.current = Date.now()
      watchConversion(made)
      client.setQueryData<{ items: Conversion[] }>(key, (old) => ({ items: [made, ...(old?.items ?? []).filter((c) => c.id !== made.id)] }))
      setFocus(made.id)
      if (!story.rightsLocked) router.refresh()
    } catch (e) { setError(e) } finally { setBusy(false) }
  }
  const submit = () => {
    const found = { ...(!rights && { rights: 'Choose who wrote this story.' }), ...(!options && { format: 'Choose a format.' }) }
    setProblem(found)
    if (found.rights) document.getElementById('rights')?.focus()
    else if (found.format) document.getElementById('format')?.focus()
    else void start(options!)
  }

  if (story.blockedReason !== null) return <Files {...{ items, start, storyId: story.id, blocked: true }} />
  if (story.chapterCount === 0) {
    return <EmptyState title="Add your first chapter" action={<ButtonLink look="primary" href={`/stories/${story.id}/chapters`}>Go to chapters</ButtonLink>}>
      Paste the text of one chapter, or upload a document with several.</EmptyState>
  }
  return (
    <div className={css.convert}>
      <div className={css.convertCover}><Cover size="large" title={story.title} author={story.authorName} language={story.language} src={coverSrc(story)} /></div>
      <div className="stack-loose">
        <div className="stack">
          {!story.rights && <RightsField id="rights" value={rights} onChange={(r) => { setRights(r); setProblem({ ...problem, rights: undefined! }) }} error={problem.rights} />}
          <RadioGroup look="cards" id="format" legend="Format" name="format" value={format} error={problem.format} onChange={(f) => { setFormat(f); setProblem({ ...problem, format: undefined! }) }}
            options={[
              { value: 'epub', label: 'EPUB', help: 'For e-readers and reading apps. Text adjusts to the screen.' },
              { value: 'pdf', label: 'PDF', help: 'For printing and marking up. Pages stay fixed.' },
            ]} />
          {format === 'pdf' && <>
            <RadioGroup look="segments" legend="Page size" name="page" value={page} options={[{ value: 'A4', label: 'A4' }, { value: 'A5', label: 'A5' }]} onChange={setPage} />
            <RadioGroup look="segments" legend="Text size" name="size" value={size}
              options={[{ value: 'small', label: 'Small' }, { value: 'medium', label: 'Medium' }, { value: 'large', label: 'Large' }]} onChange={setSize} />
          </>}
          <LimitOrError error={error} />
          {active ? <p>You can leave this page. We&apos;ll keep working on your file.</p>
            : <div className={css.sticky}><Button look="primary" busy={busy && 'Starting'} onClick={submit}>{format ? `Convert to ${format.toUpperCase()}` : 'Convert'}</Button></div>}
        </div>
        <Announce>{spoken}</Announce>
        {query.isError && <ErrorNotice error={query.error} title="We couldn't check your files" onRetry={() => void query.refetch()} />}
        <Files {...{ items, start, storyId: story.id }} />
      </div>
    </div>
  )
}

function LimitOrError({ error }: { error: unknown }) {
  if (error instanceof ApiError && error.code === 'RATE_LIMITED' && error.retryAt && error.details) {
    const { limit, window } = error.details as { limit: number; window: 'hour' | 'day' }
    const at = new Date(error.retryAt)
    const time = at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
    const day = at.toDateString() === new Date().toDateString() ? '' : ' tomorrow'
    return <Notice tone="warning" role="alert">You&apos;ve made {limit} files in the last {window}. You can convert again{day} at {time}.</Notice>
  }
  return <ErrorNotice error={error} />
}

function Files({ items, start, storyId, blocked }: { items: Conversion[]; start: (o: ConversionRequest) => Promise<void>; storyId: string; blocked?: boolean }) {
  return (
    <section className="stack-tight" aria-labelledby="files">
      <h2 id="files">Files</h2>
      {items.length === 0 && <p className="soft">No files yet. Choose a format to create one.</p>}
      <ul className={ui.rows}>{items.map((c) => <FileRow key={c.id} file={c} start={start} storyId={storyId} blocked={blocked ?? false} />)}</ul>
    </section>
  )
}

function FileRow({ file: c, start, storyId, blocked }: { file: Conversion; start: (o: ConversionRequest) => Promise<void>; storyId: string; blocked: boolean }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const act = async (run: () => Promise<void>) => {
    if (busy) return
    setBusy(true); setError(null)
    try { await run() } catch (e) { setError(e) } finally { setBusy(false) }
  }
  const again = () => void act(() => start(c.options))
  const name = nameOf(c.options)
  return (
    <li className={cx(ui.row, ui.noLead)} id={`file-${c.id}`} tabIndex={-1} aria-label={name}>
      <div className={ui.rowMain}>
        <strong>{name}</strong>
        <span className={ui.detail}>
          Made <When at={c.createdAt} time />{c.fileSize !== null && c.status === 'ready' && `, ${fileSize(c.fileSize)}`}
          {c.status === 'ready' && c.expiresAt && <>, available until <When at={c.expiresAt} /></>}
        </span>
        {c.status === 'failed' && <p className="small">
          {c.errorChapter
            ? <>We couldn&apos;t read <Link href={`/stories/${storyId}/chapters/${c.errorChapter.id}`}><Name>{c.errorChapter.title}</Name></Link>. Open it, check the text and try again.</>
            : JOB_ERROR_TEXT[(c.errorCode ?? 'UNKNOWN') as JobErrorCode] ?? JOB_ERROR_TEXT.UNKNOWN}</p>}
        {c.status === 'expired' && <p className="small">This file has expired.{!blocked && ' Convert it again.'}</p>}
        <ErrorNotice error={error} />
      </div>
      <div className={ui.rowEnd}>
        <Status is={c.status} />
        {!blocked && c.status === 'ready' && <Button aria-label={`Download ${name}`} busy={busy && 'Preparing'} onClick={() => void act(() => download(`/conversions/${c.id}/download-link`))}>Download</Button>}
        {!blocked && c.status === 'expired' && <Button aria-label={`Convert ${name} again`} busy={busy && 'Starting'} onClick={again}>Convert again</Button>}
        {!blocked && c.status === 'failed' && <Button aria-label={`Try ${name} again`} busy={busy && 'Starting'} onClick={again}>Try again</Button>}
      </div>
    </li>
  )
}
