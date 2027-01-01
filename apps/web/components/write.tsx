'use client'
import { PenLine } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { api } from '@app/shared/api-client'
import type { Language, QuickStart } from '@app/shared/schemas'
import { hasStart, keepStart, takeStart } from '@/lib/start'
import { Button, cx, Notice, Spinner } from './ui/basic.tsx'
import { RadioGroup } from './ui/fields.tsx'
import { useToast } from './ui/overlay.tsx'
import { ErrorNotice, messageFor } from './ui/page.tsx'
import css from './write.module.css'

function useStart() {
  const router = useRouter()
  return async (start: QuickStart) => {
    const { storyId, chapterId } = await api<{ storyId: string; chapterId: string }>('POST', '/stories/quick', start)
    router.push(`/stories/${storyId}/chapters/${chapterId}`)
  }
}

/** One press opens the editor on an empty page. `nav` is the version in the bar at the bottom of a phone. */
export function WriteButton({ nav, className }: { nav?: boolean; className?: string }) {
  const start = useStart()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const open = () => {
    if (busy) return
    setBusy(true)
    start({}).catch((e: unknown) => toast(messageFor(e).text)).finally(() => setBusy(false))
  }
  if (nav) return <button type="button" className={className} aria-busy={busy || undefined} onClick={open}>{busy ? <Spinner size={22} /> : <PenLine size={22} strokeWidth={1.75} aria-hidden />}Write</button>
  return <Button look="primary" className={className} busy={busy && 'Opening a page'} onClick={open}>Start writing</Button>
}

/** The open book on the home page: a title page and a first page. What is typed here becomes the first chapter. */
export function FirstPage({ signedIn }: { signedIn: boolean }) {
  const start = useStart()
  const router = useRouter()
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [language, setLanguage] = useState<Language>('en')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const firstLine = useRef<HTMLTextAreaElement>(null)
  const ar = language === 'ar'
  const go = async () => {
    if (busy) return
    setBusy(true); setError(null)
    try {
      if (signedIn) return await start({ title, text, language })
      keepStart({ title, text, language })
      router.push('/sign-up')
    } catch (e) { setError(e); setBusy(false) }
  }
  return (
    <form className={cx(css.spread, ar && css.ar)} noValidate onSubmit={(e) => { e.preventDefault(); void go() }}>
      <div className={cx(css.leaf, css.titlePage)}>
        <span className={css.ribbon} aria-hidden />
        <RadioGroup look="segments" legend="Story language" name="start-language" value={language}
          options={[{ value: 'en', label: 'English' }, { value: 'ar', label: 'Arabic' }]} onChange={setLanguage} />
        <textarea className={css.title} aria-label="Story title" rows={1} lang={language} dir={title ? 'auto' : ar ? 'rtl' : 'ltr'} maxLength={200} value={title}
          placeholder={ar ? 'عنوان قصتك' : 'Your title'} onChange={(e) => setTitle(e.target.value.replace(/\n/g, ' '))}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); firstLine.current?.focus() } }} />
      </div>
      <div className={css.leaf}>
        <textarea ref={firstLine} className={cx('story-body', css.text)} aria-label="First page" lang={language} dir={text ? 'auto' : ar ? 'rtl' : 'ltr'} maxLength={20_000} value={text}
          placeholder={ar ? 'اكتب السطر الأول هنا' : 'Type the first line here'} onChange={(e) => setText(e.target.value)} />
        <ErrorNotice error={error} />
        <div className={cx('bar', css.next)}>
          <Button submit look="primary" busy={busy && 'Opening your page'}>Keep writing</Button>
          {!signedIn && <p className="small soft">Next, create a free account to save it.</p>}
        </div>
      </div>
    </form>
  )
}

/** In the library: opens the page that was started on the home page, now that there is an account for it. */
export function OpenStart() {
  const start = useStart()
  const [state, setState] = useState<'none' | 'opening' | { error: unknown; kept: QuickStart }>('none')
  const open = (kept: QuickStart) => {
    setState('opening')
    start(kept).catch((error: unknown) => { keepStart(kept); setState({ error, kept }) })
  }
  useEffect(() => {
    const kept = takeStart()
    if (kept) open(kept) // eslint-disable-line react-hooks/set-state-in-effect
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  if (state === 'none') return null
  if (state === 'opening') return <p className="bar" role="status"><Spinner />Opening the page you started</p>
  return <ErrorNotice error={state.error} title="We couldn't open the page you started" onRetry={() => open(state.kept)} />
}

const never = () => () => {}
/** On the sign-up and sign-in pages. */
export function StartNote() {
  const waiting = useSyncExternalStore(never, hasStart, () => false)
  return waiting ? <Notice tone="info">The page you started is waiting in this tab. It opens as soon as you have an account.</Notice> : null
}
