'use client'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { GripVertical } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useRef, useState, type DragEvent } from 'react'
import { api } from '@app/shared/api-client'
import { MAX_UPLOAD_BYTES } from '@app/shared/limits'
import type { Chapter, ChapterItem, ImportView, Language } from '@app/shared/schemas'
import { upload } from '@/lib/upload'
import { SplitReview, waitForImport } from './split-review.tsx'
import { Button, ButtonLink, cx, EmptyState, Name, PlaceholderRows, plural } from './ui/basic.tsx'
import { TextField } from './ui/fields.tsx'
import { ConfirmDialog, Dialog, DialogActions, Menu, useToast } from './ui/overlay.tsx'
import { Announce, ErrorNotice, messageFor } from './ui/page.tsx'
import { UploadArea } from './upload-area.tsx'
import ui from './ui/ui.module.css'
import css from './story.module.css'

const FILE_ERRORS = {
  FILE_TOO_LARGE: 'This file is larger than 10 MB. Split it into smaller files.',
  UNSUPPORTED_TYPE: "We can't read this type of file. Use DOCX, TXT or HTML.",
  UNREADABLE_FILE: "We couldn't open this file. Save a new copy and try that one.",
  NO_TEXT_FOUND: "We found no text in this file. Scanned pages don't contain text we can read.",
}
type List = { items: ChapterItem[] }
export const newChapterName = (language: Language, n: number) => (language === 'ar' ? `الفصل ${n}` : `Chapter ${n}`)

export function Chapters({ storyId, language, first }: { storyId: string; language: Language; first: ChapterItem[] }) {
  const key = ['chapters', storyId]
  const client = useQueryClient()
  const router = useRouter()
  const toast = useToast()
  const [review, setReview] = useState<ImportView | null>(null)
  const [uploading, setUploading] = useState(false)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<ChapterItem | null>(null)
  const [moving, setMoving] = useState<ChapterItem | null>(null)
  const [spoken, setSpoken] = useState('')
  const [drag, setDrag] = useState<{ id: string; over?: string; after?: boolean } | null>(null)
  const list = useRef<HTMLOListElement>(null)

  const query = useQuery({
    queryKey: key, queryFn: () => api<List>('GET', `/stories/${storyId}/chapters`), initialData: { items: first }, refetchOnMount: 'always',
  })
  const items = query.data.items
  const words = items.reduce((n, c) => n + c.wordCount, 0)
  const failed = (e: unknown) => toastError(messageFor(e).text)
  const [problem, toastError] = useState('')

  const order = useMutation({
    mutationFn: (ids: string[]) => api<List>('PUT', `/stories/${storyId}/chapters/order`, { ids }),
    onMutate: (ids) => {
      const byId = new Map(items.map((c) => [c.id, c]))
      client.setQueryData<List>(key, { items: ids.map((id, i) => ({ ...byId.get(id)!, position: i + 1 })) })
    },
    onSuccess: (data) => client.setQueryData<List>(key, data),
    onError: (e) => { failed(e); void query.refetch() },
  })
  const move = (chapter: ChapterItem, to: number) => {
    const from = items.findIndex((c) => c.id === chapter.id)
    const target = Math.min(Math.max(to, 1), items.length)
    if (from < 0 || from === target - 1) return
    const ids = items.map((c) => c.id)
    ids.splice(target - 1, 0, ...ids.splice(from, 1))
    setSpoken(`Chapter ${from + 1}, ${chapter.title}, moved to position ${target} of ${items.length}`)
    toastError('')
    order.mutate(ids)
  }
  const drop = () => {
    if (drag?.over && drag.over !== drag.id) {
      const from = items.findIndex((c) => c.id === drag.id)
      const over = items.findIndex((c) => c.id === drag.over)
      const slot = over + (drag.after ? 1 : 0)
      move(items[from]!, slot > from ? slot : slot + 1)
    }
    setDrag(null)
  }
  const paste = useMutation({
    mutationFn: () => api<Chapter>('POST', `/stories/${storyId}/chapters`, { title: newChapterName(language, items.length + 1) }),
    onSuccess: (c) => router.push(`/stories/${storyId}/chapters/${c.id}`),
    onError: failed,
  })
  const rename = async (c: ChapterItem, title: string) => {
    setRenaming(null)
    if (!title.trim() || title.trim() === c.title) return
    try { await api('PATCH', `/chapters/${c.id}`, { title, version: c.version }) } catch (e) { failed(e) }
    void query.refetch()
  }

  if (review?.proposal) {
    return <SplitReview view={review} language={language}
      onCancel={() => { void api('DELETE', `/imports/${review.id}`).catch(() => {}); setReview(null) }}
      onAdded={(n) => { setReview(null); toast(`${plural(n, 'chapter')} added`); void query.refetch(); router.refresh() }} />
  }

  const actions = (
    <div className="bar">
      <Button busy={paste.isPending && 'Opening the editor'} onClick={() => paste.mutate()}>Paste text</Button>
      <Button aria-expanded={uploading} onClick={() => setUploading(!uploading)}>Upload a file</Button>
    </div>
  )
  const uploadArea = uploading && (
    <UploadArea accept=".docx,.txt,.html,.htm" rules="DOCX, TXT or HTML, up to 10 MB" maxBytes={MAX_UPLOAD_BYTES} errors={FILE_ERRORS}
      send={async (file, progress, signal) => {
        const started = await upload<ImportView>('POST', `/stories/${storyId}/imports`, file, progress, signal)
        const view = await waitForImport(started.id, signal)
        setUploading(false)
        setReview(view)
      }} />
  )

  return (
    <div className="stack">
      <Announce>{spoken}</Announce>
      {query.isError && <ErrorNotice error={query.error} title="We couldn't load the chapters" onRetry={() => void query.refetch()} />}
      {problem && <div role="alert" className={ui.error}>{problem}</div>}
      {items.length === 0
        ? <><EmptyState title="Add your first chapter" action={actions}>Paste the text of one chapter, or upload a document with several.</EmptyState>{uploadArea}</>
        : <>
          <div className="bar between"><p className="soft">{plural(items.length, 'chapter')}, {plural(words, 'word')}</p>{actions}</div>
          {uploadArea}
          <ol className={ui.rows} ref={list} onDragOver={(e) => scrollNearEdge(e)}>
            {items.map((c, i) => (
              <li key={c.id} className={css.chapter} data-dragging={drag?.id === c.id}
                data-drop={drag?.over === c.id && drag.id !== c.id ? (drag.after ? 'after' : 'before') : undefined}
                onDragOver={(e) => {
                  if (!drag) return
                  e.preventDefault()
                  const box = e.currentTarget.getBoundingClientRect()
                  const after = e.clientY > box.top + box.height / 2
                  if (drag.over !== c.id || drag.after !== after) setDrag({ id: drag.id, over: c.id, after })
                }}
                onDrop={(e) => { e.preventDefault(); drop() }}>
                <div className={ui.row}>
                  <div className={css.lead}>
                    <button type="button" className={cx(ui.button, ui.iconButton, css.handle)} draggable title="Drag to move, or press the arrow keys"
                      aria-label={`Move ${c.title}`}
                      onKeyDown={(e) => {
                        const step = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0
                        if (step) { e.preventDefault(); move(c, i + 1 + step) }
                      }}
                      onDragStart={(e) => {
                        e.dataTransfer.effectAllowed = 'move'
                        e.dataTransfer.setData('text/plain', c.title)
                        e.dataTransfer.setDragImage(e.currentTarget.closest('li')!, 20, 30)
                        setDrag({ id: c.id })
                      }}
                      onDragEnd={() => setDrag(null)}><GripVertical size={20} aria-hidden /></button>
                    <span className={css.position}>{i + 1}</span>
                  </div>
                  <div className={ui.rowMain}>
                    {renaming === c.id ? <Rename chapter={c} onSave={(t) => void rename(c, t)} onCancel={() => setRenaming(null)} />
                      : <Link href={`/stories/${storyId}/chapters/${c.id}`} className={cx(ui.rowLink, 'story-item two-lines')} lang={language}><Name>{c.title}</Name></Link>}
                    <span className={ui.detail}>{plural(c.wordCount, 'word')}</span>
                  </div>
                  <div className={ui.rowEnd}>
                    <Menu label={`More actions for ${c.title}`} items={[
                      { label: 'Rename', onSelect: () => setRenaming(c.id) },
                      { label: 'Move up', disabled: i === 0, onSelect: () => move(c, i) },
                      { label: 'Move down', disabled: i === items.length - 1, onSelect: () => move(c, i + 2) },
                      { label: 'Move to position', disabled: items.length < 2, onSelect: () => setMoving(c) },
                      { label: 'Delete chapter', destructive: true, onSelect: () => setDeleting(c) },
                    ]} />
                  </div>
                </div>
              </li>
            ))}
          </ol>
          <div className={css.sticky}><ButtonLink look="primary" href={`/stories/${storyId}/convert`}>Convert</ButtonLink></div>
        </>}
      {query.isPending && <PlaceholderRows />}
      {moving && <MoveDialog chapter={moving} count={items.length} onClose={() => setMoving(null)} onMove={(to) => { move(moving, to); setMoving(null) }} />}
      {deleting && <DeleteChapter chapter={deleting} onClose={() => setDeleting(null)}
        onDeleted={() => { setDeleting(null); toast('Chapter deleted'); void query.refetch() }} />}
    </div>
  )
}

/** Native dragging scrolls slowly or not at all near an edge in some browsers. */
function scrollNearEdge(e: DragEvent) {
  const edge = 80
  if (e.clientY < edge) window.scrollBy(0, -12)
  else if (e.clientY > window.innerHeight - edge) window.scrollBy(0, 12)
}

function Rename({ chapter, onSave, onCancel }: { chapter: ChapterItem; onSave: (t: string) => void; onCancel: () => void }) {
  const [title, setTitle] = useState(chapter.title)
  const done = useRef(false)
  const end = (save: boolean) => { if (done.current) return; done.current = true; if (save) onSave(title); else onCancel() }
  return (
    <div className={css.rename}>
      <input autoFocus dir="auto" aria-label="Chapter name" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} onFocus={(e) => e.target.select()}
        onBlur={() => end(true)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) end(true); if (e.key === 'Escape') end(false) }} />
    </div>
  )
}

function MoveDialog({ chapter, count, onClose, onMove }: { chapter: ChapterItem; count: number; onClose: () => void; onMove: (to: number) => void }) {
  const [to, setTo] = useState(String(chapter.position))
  const [error, setError] = useState<string>()
  return (
    <Dialog title="Move to position" onClose={onClose}>
      <form className="stack" noValidate onSubmit={(e) => {
        e.preventDefault()
        const n = Number(to)
        if (Number.isInteger(n) && n >= 1 && n <= count) onMove(n)
        else setError(`Enter a number from 1 to ${count}.`)
      }}>
        <TextField label="New position" help={`From 1 to ${count}`} inputMode="numeric" value={to} error={error} autoFocus onChange={(e) => { setTo(e.target.value); setError(undefined) }} />
        <DialogActions><Button onClick={onClose}>Cancel</Button><Button submit look="primary">Move chapter</Button></DialogActions>
      </form>
    </Dialog>
  )
}

function DeleteChapter({ chapter, onClose, onDeleted }: { chapter: ChapterItem; onClose: () => void; onDeleted: () => void }) {
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  return (
    <ConfirmDialog title="Delete this chapter?" keep="Keep chapter" confirm="Delete chapter" busy={busy && 'Deleting chapter'} onClose={onClose} error={<ErrorNotice error={error} />}
      onConfirm={() => { setBusy(true); api('DELETE', `/chapters/${chapter.id}`).then(onDeleted, (e: unknown) => { setError(e); setBusy(false) }) }}>
      This deletes <Name>{chapter.title}</Name> and its {plural(chapter.wordCount, 'word')}. You can&apos;t undo it.
    </ConfirmDialog>
  )
}
