'use client'
import { useMemo, useState } from 'react'
import { api, ApiError } from '@app/shared/api-client'
import type { ErrorCode } from '@app/shared/errors'
import type { ImportProposal, ImportView, Language } from '@app/shared/schemas'
import { Button, Name, Notice, plural } from './ui/basic.tsx'
import { TextField } from './ui/fields.tsx'
import { ErrorNotice } from './ui/page.tsx'
import css from './story.module.css'

/** Waits until the worker has read the file. */
export async function waitForImport(id: string, signal: AbortSignal): Promise<ImportView> {
  for (let i = 0; ; i++) {
    if (signal.aborted) {
      void api('DELETE', `/imports/${id}`).catch(() => {})
      throw new DOMException('Canceled', 'AbortError')
    }
    const view = await api<ImportView>('GET', `/imports/${id}`)
    if (view.status === 'ready') return view
    if (view.status === 'failed') {
      const known: ErrorCode[] = ['UNREADABLE_FILE', 'NO_TEXT_FOUND']
      throw new ApiError(known.find((c) => c === view.errorCode) ?? 'UNREADABLE_FILE', '')
    }
    await new Promise((r) => setTimeout(r, i < 10 ? 500 : 2000))
  }
}

type Part = { from: number; to: number }
interface Draft { key: number; title: string; parts: Part[]; start: number; open: boolean; renaming: boolean }

const blocksOf = (parts: Part[]) => parts.flatMap(({ from, to }) => Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i))

/** FR15: the person checks the proposed split before anything is saved. */
export function SplitReview({ view, language, onCancel, onAdded }: {
  view: ImportView; language: Language; onCancel: () => void; onAdded: (count: number) => void
}) {
  const proposal = view.proposal as ImportProposal
  const [chapters, setChapters] = useState<Draft[]>(() => proposal.chapters.map((c, i) => (
    { key: i, title: c.title, parts: [{ from: c.from, to: c.to }], start: c.start, open: false, renaming: false })))
  const [nextKey, setNextKey] = useState(proposal.chapters.length)
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)

  const change = (key: number, patch: Partial<Draft>) => setChapters((all) => all.map((c) => (c.key === key ? { ...c, ...patch } : c)))
  const join = (index: number) => setChapters((all) => {
    const [previous, current] = [all[index - 1]!, all[index]!]
    // The chapter's own heading comes back as text, so joining loses nothing.
    const [head, ...rest] = current.parts
    const parts = [...previous.parts, { from: Math.min(current.start, head!.from), to: head!.to }, ...rest]
    return all.flatMap((c, i) => (i === index - 1 ? [{ ...previous, parts }] : i === index ? [] : [c]))
  })
  const split = (index: number, block: number) => {
    setChapters((all) => {
      const chapter = all[index]!
      const before: Part[] = []
      const after: Part[] = []
      for (const p of chapter.parts) {
        if (p.to < block) before.push(p)
        else if (p.from >= block) after.push(p)
        else { before.push({ from: p.from, to: block - 1 }); after.push({ from: block, to: p.to }) }
      }
      const first = proposal.blocks[block]!
      const title = (first.heading ? first.text : `${chapter.title} (2)`).slice(0, 200)
      if (first.heading && after[0]) after[0] = { from: block + 1, to: after[0].to }
      return [...all.slice(0, index), { ...chapter, parts: before },
        { key: nextKey, title, parts: after, start: block, open: true, renaming: false }, ...all.slice(index + 1)]
    })
    setNextKey(nextKey + 1)
  }
  const add = async () => {
    setBusy(true); setError(null)
    try {
      const body = { chapters: chapters.map((c) => ({ title: c.title.trim() || 'Chapter', parts: c.parts })) }
      onAdded((await api<{ added: number }>('POST', `/imports/${view.id}/confirm`, body)).added)
    } catch (e) { setError(e); setBusy(false) }
  }

  return (
    <div className="stack">
      <div className="stack-tight"><h2>Check the chapters</h2><p>Nothing is saved until you add them.</p></div>
      {proposal.removedImages > 0 && <Notice tone="info">We removed {plural(proposal.removedImages, 'image')}. Chapters can contain text only.</Notice>}
      <ol>
        {chapters.map((c, i) => <ProposedChapter key={c.key} chapter={c} index={i} blocks={proposal.blocks} language={language}
          onChange={(p) => change(c.key, p)} onJoin={() => join(i)} onSplit={(b) => split(i, b)}
          onLeaveOut={() => setChapters((all) => all.filter((x) => x.key !== c.key))} />)}
      </ol>
      {chapters.length === 0 && <Notice tone="warning">You left out every chapter. Cancel, then upload the file again to start over.</Notice>}
      <ErrorNotice error={error} />
      <div className="bar">
        <Button look="primary" disabled={!chapters.length} busy={busy && 'Adding chapters'} onClick={() => void add()}>Add {plural(chapters.length, 'chapter')}</Button>
        <Button onClick={onCancel}>Cancel</Button>
      </div>
    </div>
  )
}

function ProposedChapter({ chapter: c, index, blocks, language, onChange, onJoin, onSplit, onLeaveOut }: {
  chapter: Draft; index: number; blocks: ImportProposal['blocks']; language: Language
  onChange: (p: Partial<Draft>) => void; onJoin: () => void; onSplit: (block: number) => void; onLeaveOut: () => void
}) {
  const own = useMemo(() => blocksOf(c.parts), [c.parts])
  const words = own.reduce((n, b) => n + (blocks[b]?.words ?? 0), 0)
  return (
    <li className={css.proposal}>
      {c.renaming
        ? <TextField label="Chapter name" dir="auto" autoFocus maxLength={200} value={c.title} onChange={(e) => onChange({ title: e.target.value })}
            onBlur={() => onChange({ renaming: false })} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') onChange({ renaming: false }) }} />
        : <h3 className="story-item" lang={language}><Name>{c.title}</Name></h3>}
      <p className="small soft">{plural(words, 'word')}</p>
      {own[0] !== undefined && !c.open && <p className={css.first} dir="auto">{blocks[own[0]]?.text}</p>}
      <div className="bar">
        <Button look="quiet" onClick={() => onChange({ renaming: true })}>Rename</Button>
        {index > 0 && <Button look="quiet" onClick={onJoin}>Join with previous</Button>}
        {own.length > 1 && <Button look="quiet" aria-expanded={c.open} onClick={() => onChange({ open: !c.open })}>{c.open ? 'Close' : 'Open to split'}</Button>}
        <Button look="quiet" onClick={onLeaveOut}>Leave out</Button>
      </div>
      {c.open && <div className={css.split} tabIndex={0} role="group" aria-label={`Paragraphs of ${c.title}`}>
        {own.map((b, i) => (
          <div key={b}>
            {i > 0 && <Button look="quiet" aria-label={`Split here, before: ${blocks[b]!.text.slice(0, 40)}`} onClick={() => onSplit(b)}>Split here</Button>}
            <p dir="auto">{blocks[b]!.text}</p>
          </div>
        ))}
      </div>}
    </li>
  )
}
