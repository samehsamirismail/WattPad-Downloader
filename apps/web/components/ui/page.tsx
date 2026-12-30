'use client'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ApiError } from '@app/shared/api-client'
import { errorText } from '@app/shared/errors'
import { Button, Notice } from './basic.tsx'

let firstPage = true
/** The page's main heading. It takes focus after a page change, so screen readers start there. */
export function PageTitle({ children, className, lang }: { children: ReactNode; className?: string; lang?: string }) {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (!firstPage) ref.current?.focus({ preventScroll: true })
    firstPage = false
  }, [])
  return <h1 ref={ref} tabIndex={-1} className={className} lang={lang}>{children}</h1>
}

export function messageFor(error: unknown): { text: string; reference: string } {
  if (error instanceof ApiError) {
    const internal = error.code === 'INTERNAL'
    return { text: errorText(error.code, error.retryAt), reference: internal ? error.reference : '' }
  }
  return { text: errorText('INTERNAL'), reference: '' }
}

const LIMITS = new Set(['RATE_LIMITED', 'CODE_LOCKED', 'SMS_PAUSED', 'CHAPTER_LIMIT_REACHED', 'WORD_LIMIT_REACHED'])
export function ErrorNotice({ error, title, onRetry }: { error: unknown; title?: string; onRetry?: () => void }) {
  if (!error) return null
  const { text, reference } = messageFor(error)
  const limit = error instanceof ApiError && LIMITS.has(error.code)
  return (
    <Notice tone={limit ? 'warning' : 'danger'} {...(title && { title })}
      action={onRetry && <Button look="quiet" onClick={onRetry}>Try again</Button>}>
      {(!title || limit) && text}{reference && <span className="small soft"> Reference: {reference}</span>}
    </Notice>
  )
}

const DATE: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' }
const TIME: Intl.DateTimeFormatOptions = { ...DATE, hour: 'numeric', minute: '2-digit' }
/** The server does not know the visitor's time zone, so it writes UTC and the browser corrects it. */
export function When({ at, time }: { at: string; time?: boolean }) {
  const [zone, setZone] = useState<string | undefined>('UTC')
  useEffect(() => setZone(undefined), []) // eslint-disable-line react-hooks/set-state-in-effect
  return <time dateTime={at}>{new Date(at).toLocaleString('en-US', { ...(time ? TIME : DATE), timeZone: zone })}</time>
}

/** Text for screen readers only, spoken when it changes. */
export const Announce = ({ children }: { children: string }) => <div className="visually-hidden" role="status">{children}</div>
