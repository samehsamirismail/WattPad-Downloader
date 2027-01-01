'use client'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react'
import { Asterisk, Bold, ChevronLeft, Heading2, Italic, Redo2, Undo2 } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { api, ApiError } from '@app/shared/api-client'
import { countImages, editorExtensions } from '@app/shared/editor'
import type { Chapter, ChapterItem, Language } from '@app/shared/schemas'
import { dropDraft, readDraft, sameText, writeDraft } from '@/lib/drafts'
import { readPasted } from '@/lib/paste'
import { Button, IconButton, Name, Notice, PlaceholderRows, plural, Status } from './ui/basic.tsx'
import { Dialog, DialogActions } from './ui/overlay.tsx'
import { Announce, ErrorNotice, messageFor, PageTitle, When } from './ui/page.tsx'
import css from './story.module.css'

const SAVE_AFTER = 1000
const RETRY = [2, 5, 15, 30] // seconds, and then every 30
type Saving = 'saved' | 'saving' | 'unsaved'
interface Version { title: string; html: string; at: string }

interface Props { storyId: string; userId: string; chapterId: string; language: Language; chapters: ChapterItem[] }

/** S8. The text always comes from the API, because a page restored by "Back" could hold an old version. */
export function ChapterEditor(props: Props) {
  const query = useQuery({
    queryKey: ['chapter', props.chapterId], queryFn: () => api<Chapter>('GET', `/chapters/${props.chapterId}`),
    staleTime: Infinity, gcTime: 0, refetchOnWindowFocus: false, refetchOnReconnect: false,
  })
  if (query.data) return <Sheet {...props} chapter={query.data} />
  return <div className="page w-reading"><h1 className="visually-hidden">Chapter</h1>
    {query.isError ? <ErrorNotice error={query.error} title="We couldn't load this chapter" onRetry={() => void query.refetch()} /> : <PlaceholderRows count={3} />}</div>
}

function Sheet({ storyId, userId, chapter, language, chapters }: Props & { chapter: Chapter }) {
  const [title, setTitle] = useState(chapter.title)
  const [images, setImages] = useState(0)
  const client = useQueryClient()

  const editor = useEditor({
    extensions: editorExtensions, content: chapter.html, immediatelyRender: false, injectCSS: false, shouldRerenderOnTransaction: false,
    editorProps: {
      attributes: { role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Chapter text', lang: language, dir: language === 'ar' ? 'rtl' : 'ltr', class: 'story-body' },
      transformPastedHTML: (html) => {
        const found = countImages(html)
        if (found) setImages(found)
        return readPasted(html)
      },
    },
  })
  const { status, error, spoken, conflict, changed, resolve } = useAutosave({ userId, chapter, editor, title, setTitle })
  const save = (t: string) => { setTitle(t); changed(t) }
  // An empty chapter is there to be written, so typing can start at once.
  useEffect(() => { if (editor && !chapter.html) editor.commands.focus('end') }, [editor, chapter.html])
  // The chapter list and the story totals are out of date after leaving.
  useEffect(() => () => { void client.invalidateQueries({ queryKey: ['chapters', storyId] }) }, [client, storyId])

  const at = chapters.findIndex((c) => c.id === chapter.id)
  const near = (c: ChapterItem | undefined, label: string) =>
    c && <Link href={`/stories/${storyId}/chapters/${c.id}`}>{label}:&nbsp;<Name>{c.title}</Name></Link>
  return (
    <div className={css.editorLayout} data-editor>
      <div className={css.editorColumns}>
        <nav className={css.sidebar} aria-label="Chapters">
          <Link href={`/stories/${storyId}/chapters`}>All chapters</Link>
          <Link href={`/stories/${storyId}/publish`}>Publish</Link>
          <ol>{chapters.map((c) => <li key={c.id}>
            <Link prefetch={false} href={`/stories/${storyId}/chapters/${c.id}`} aria-current={c.id === chapter.id ? 'page' : undefined} lang={language}>
              <Name>{c.id === chapter.id ? title || c.title : c.title}</Name></Link></li>)}</ol>
        </nav>
        <main id="main">
          <PageTitle className="visually-hidden">{`Edit ${chapter.title}`}</PageTitle>
          <div className={css.compactBar}><Link className={css.backLink} href={`/stories/${storyId}/chapters`}><ChevronLeft size={20} strokeWidth={1.75} aria-hidden />Chapters</Link>
            <Link className={css.backLink} href={`/stories/${storyId}/publish`}>Publish</Link></div>
          <Toolbar editor={editor}>
            {status === 'unsaved' ? <Status is="unsaved" label="Not saved. We'll keep trying." /> : <Status is={status} />}
          </Toolbar>
          <Announce>{spoken}</Announce>
          <div className={css.notices}>
            {error instanceof ApiError && error.code === 'SIGN_IN_REQUIRED'
              ? <Notice tone="warning" title="You're signed out">
                Your text is kept on this device. <Link href={`/sign-in?next=/stories/${storyId}/chapters/${chapter.id}`}>Sign in</Link> to save it.</Notice>
              : error ? <Notice tone="danger">{messageFor(error).text} Your text is kept on this device.</Notice> : null}
            {images > 0 && <Notice tone="info" action={<Button look="quiet" onClick={() => setImages(0)}>Got it</Button>}>
              We removed {plural(images, 'image')}. Chapters can contain text only.</Notice>}
          </div>
          <div className={css.sheet}>
            <textarea className={css.titleInput} aria-label="Chapter name" rows={1} lang={language} dir="auto" maxLength={200} value={title}
              onChange={(e) => save(e.target.value.replace(/\n/g, ' '))}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); editor?.commands.focus('start') } }} />
            <EditorContent editor={editor} />
          </div>
          <nav className={css.near} aria-label="Nearby chapters">{near(chapters[at - 1], 'Previous')}{near(chapters[at + 1], 'Next')}</nav>
        </main>
      </div>
      {conflict && <Conflict language={language} {...conflict} onResolve={resolve} />}
    </div>
  )
}

function useAutosave({ userId, chapter, editor, title, setTitle }: {
  userId: string; chapter: Chapter; editor: Editor | null; title: string; setTitle: (t: string) => void
}) {
  const router = useRouter()
  const [status, setStatus] = useState<Saving>('saved')
  const [error, setError] = useState<unknown>(null)
  // Only a failure and the first save after it are spoken (DESIGN 12.2).
  const [spoken, setSpoken] = useState('')
  const [conflict, setConflict] = useState<{ mine: Version; theirs: Chapter } | null>(null)
  const state = useRef({
    version: chapter.version, saved: { title: chapter.title, html: chapter.html }, title, dirty: false,
    timer: undefined as ReturnType<typeof setTimeout> | undefined, busy: false, stopped: false, tries: 0,
  })
  const saveRef = useRef<() => Promise<void>>(async () => {})
  const plan = useCallback((ms: number) => {
    clearTimeout(state.current.timer)
    state.current.timer = setTimeout(() => void saveRef.current(), ms)
  }, [])

  const save = async () => {
    const s = state.current
    if (!editor || !s.dirty || s.busy || s.stopped) return
    clearTimeout(s.timer)
    const now = { title: s.title.trim() || s.saved.title, html: editor.getHTML() }
    s.busy = true
    s.dirty = false
    setStatus('saving')
    try {
      const saved = await api<Chapter>('PATCH', `/chapters/${chapter.id}`, {
        version: s.version, ...(now.html !== s.saved.html && { html: now.html }), ...((now.title !== s.saved.title || now.html === s.saved.html) && { title: now.title }),
      }).catch((e: unknown) => {
        // An earlier save whose answer never arrived looks like another device, with the same text.
        if (e instanceof ApiError && e.code === 'CHAPTER_CONFLICT' && sameText(now, e.details as Chapter)) return e.details as Chapter
        throw e
      })
      s.version = saved.version
      s.saved = now
      s.tries = 0
      setError(null)
      setSpoken((was) => (was === 'Not saved' ? 'Saved' : was))
      if (s.dirty) { keep(); plan(SAVE_AFTER) } else { dropDraft(userId, chapter.id); setStatus('saved') }
    } catch (e) {
      s.dirty = true
      setStatus('unsaved')
      setSpoken('Not saved')
      if (e instanceof ApiError && e.code === 'CHAPTER_CONFLICT') {
        s.stopped = true
        setConflict({ mine: { ...now, at: new Date().toISOString() }, theirs: e.details as Chapter })
      } else if (e instanceof ApiError && !['UNAVAILABLE', 'INTERNAL', 'RATE_LIMITED'].includes(e.code)) {
        setError(e) // Trying again without a change would fail the same way.
      } else {
        plan(RETRY[Math.min(s.tries++, RETRY.length - 1)]! * 1000)
      }
    } finally {
      s.busy = false
    }
  }
  const keep = () => {
    if (editor && !editor.isDestroyed) {
      writeDraft(userId, chapter.id, { title: state.current.title, html: editor.getHTML(), version: state.current.version, at: new Date().toISOString() })
    }
  }
  const changed = (newTitle?: string) => {
    if (newTitle !== undefined) state.current.title = newTitle
    state.current.dirty = true
    keep()
    setStatus((was) => (was === 'saved' ? 'saving' : was))
    if (!state.current.stopped) plan(SAVE_AFTER)
  }
  useEffect(() => { saveRef.current = save })

  // Text that never reached the server is still on this device.
  useEffect(() => {
    if (!editor) return
    const s = state.current
    const draft = readDraft(userId, chapter.id)
    const same = draft && sameText(draft, chapter)
    if (same) dropDraft(userId, chapter.id)
    else if (draft) {
      if (draft.version === chapter.version) {
        editor.commands.setContent(draft.html, { emitUpdate: false })
        setTitle(draft.title); s.title = draft.title; s.dirty = true
        setStatus('saving') // eslint-disable-line react-hooks/set-state-in-effect
        plan(0)
      } else {
        s.stopped = true
        setConflict({ mine: draft, theirs: chapter })
      }
    }
    const flush = () => { if (document.hidden) void saveRef.current() }
    document.addEventListener('visibilitychange', flush)
    return () => {
      document.removeEventListener('visibilitychange', flush)
      // The next page may have loaded before this save, so it loads again.
      if (s.dirty) void saveRef.current().then(() => router.refresh())
      clearTimeout(s.timer)
    }
    // Once per chapter: the editor is made once and the chapter is never reloaded while open.
  }, [editor]) // eslint-disable-line react-hooks/exhaustive-deps

  const onUpdate = useRef(changed)
  useEffect(() => { onUpdate.current = changed })
  useEffect(() => {
    if (!editor) return
    const update = () => onUpdate.current()
    editor.on('update', update)
    return () => { editor.off('update', update) }
  }, [editor])

  const resolve = (choice: 'mine' | 'theirs') => {
    if (!conflict || !editor) return
    const s = state.current
    const { mine, theirs } = conflict
    const chosen = choice === 'mine' ? mine : theirs
    s.version = theirs.version
    s.saved = { title: theirs.title, html: theirs.html }
    s.stopped = false
    s.tries = 0
    s.title = chosen.title
    setTitle(chosen.title)
    if (editor.getHTML() !== chosen.html) editor.commands.setContent(chosen.html, { emitUpdate: false })
    s.dirty = choice === 'mine'
    if (choice === 'mine') { keep(); setStatus('saving'); plan(0) } else { dropDraft(userId, chapter.id); setStatus('saved') }
    setConflict(null)
  }
  return { status, error, spoken, conflict, changed, resolve }
}

function Toolbar({ editor, children }: { editor: Editor | null; children: ReactNode }) {
  const on = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      heading: e?.isActive('heading') ?? false, bold: e?.isActive('bold') ?? false, italic: e?.isActive('italic') ?? false,
      undo: e?.can().undo() ?? false, redo: e?.can().redo() ?? false,
    }),
  })
  const run = (act: (chain: ReturnType<Editor['chain']>) => ReturnType<Editor['chain']>) => () => { if (editor) act(editor.chain().focus()).run() }
  // Keeps the cursor in the text while a button is pressed.
  const hold = { onMouseDown: (e: { preventDefault: () => void }) => e.preventDefault() }
  return (
    <div className={css.toolbar} role="group" aria-label="Formatting">
      <IconButton {...hold} label="Heading" aria-pressed={on?.heading ?? false} onClick={run((c) => c.toggleHeading({ level: 2 }))}><Heading2 size={20} /></IconButton>
      <IconButton {...hold} label="Bold" aria-pressed={on?.bold ?? false} onClick={run((c) => c.toggleBold())}><Bold size={20} /></IconButton>
      <IconButton {...hold} label="Italic" aria-pressed={on?.italic ?? false} onClick={run((c) => c.toggleItalic())}><Italic size={20} /></IconButton>
      <IconButton {...hold} label="Scene break" onClick={run((c) => c.setHorizontalRule())}><Asterisk size={20} /></IconButton>
      <IconButton {...hold} label="Undo" disabled={!on?.undo} onClick={run((c) => c.undo())}><Undo2 size={20} /></IconButton>
      <IconButton {...hold} label="Redo" disabled={!on?.redo} onClick={run((c) => c.redo())}><Redo2 size={20} /></IconButton>
      <div className={css.toolbarStatus}>{children}</div>
    </div>
  )
}

const plain = (html: string) => new DOMParser().parseFromString(html.replace(/<\/(p|h2)>|<br>|<hr>/g, '$&\n'), 'text/html').body.textContent ?? ''

function Conflict({ mine, theirs, language, onResolve }: {
  mine: Version; theirs: Chapter; language: Language; onResolve: (choice: 'mine' | 'theirs') => void
}) {
  const show = (heading: string, at: string, v: { title: string; html: string }) => (
    <section className={css.version}>
      <h3>{heading}</h3><p className="small soft">Changed <When at={at} time /></p>
      <div tabIndex={0} role="group" aria-label={heading} lang={language} dir="auto"><strong>{v.title}</strong>{'\n'}{plain(v.html)}</div>
    </section>
  )
  return (
    // Leaving without a choice would lose one of the two, so Escape does nothing.
    <Dialog wide title="This chapter changed on another device" onClose={() => {}}>
      <p>Choose which text to keep. The other one is deleted.</p>
      <div className={css.versions}>{show('This version', mine.at, mine)}{show('The other version', theirs.updatedAt, theirs)}</div>
      <DialogActions><Button onClick={() => onResolve('theirs')}>Use the other version</Button><Button look="primary" onClick={() => onResolve('mine')}>Keep this version</Button></DialogActions>
    </Dialog>
  )
}
