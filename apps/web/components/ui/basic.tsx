import Link from 'next/link'
import {
  Ban, Check, CircleAlert, CircleCheck, Clock, ClockAlert, Info, LoaderCircle, TriangleAlert,
} from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { bindingOf } from '@app/shared/tokens'
import type { ConversionStatus } from '@app/shared/schemas'
import css from './ui.module.css'

export const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ')

export const Spinner = ({ size = 20 }: { size?: number }) => (
  <span className="spin" aria-hidden><LoaderCircle size={size} strokeWidth={1.75} className={css.spinner} display="block" /></span>
)

type Look = 'primary' | 'secondary' | 'quiet' | 'destructive'
type ButtonProps = Omit<ComponentProps<'button'>, 'type'> & {
  look?: Look
  /** While set, replaces the label and ignores further presses. */
  busy?: string | false
  submit?: boolean
  full?: boolean
}

export function Button({ look = 'secondary', busy, submit, full, className, children, onClick, ...rest }: ButtonProps) {
  return (
    <button
      type={submit ? 'submit' : 'button'}
      className={cx(css.button, css[look], full && css.full, className)}
      aria-busy={busy ? true : undefined}
      onClick={busy ? (e) => e.preventDefault() : onClick}
      {...rest}
    >
      {busy ? <><Spinner />{busy}</> : children}
    </button>
  )
}

export const ButtonLink = ({ look = 'secondary', full, className, ...rest }: ComponentProps<typeof Link> & { look?: Look; full?: boolean }) =>
  <Link className={cx(css.button, css[look], full && css.full, className)} {...rest} />

export const IconButton = ({ label, className, ...rest }: Omit<ComponentProps<'button'>, 'type'> & { label: string }) =>
  <button type="button" aria-label={label} title={label} className={cx(css.button, css.quiet, css.iconButton, className)} {...rest} />

type Tone = 'info' | 'success' | 'warning' | 'danger'
const NOTICE_ICON = { info: Info, success: CircleCheck, warning: TriangleAlert, danger: CircleAlert }

export function Notice({ tone, title, children, action, ...rest }: {
  tone: Tone; title?: string; children?: ReactNode; action?: ReactNode
} & Omit<ComponentProps<'div'>, 'title'>) {
  const Icon = NOTICE_ICON[tone]
  return (
    <div className={cx(css.notice, css[tone])} role={tone === 'danger' ? 'alert' : undefined} {...rest}>
      <Icon size={20} strokeWidth={1.75} aria-hidden />
      <div>{title && <strong>{title}</strong>}{children && <div>{children}</div>}{action}</div>
    </div>
  )
}

const STATUS = {
  waiting: ['Waiting', Clock, 'toneSoft'],
  converting: ['Converting', null, 'toneCloth'],
  ready: ['Ready', Check, 'toneSuccess'],
  failed: ['Failed', CircleAlert, 'toneError'],
  expired: ['Expired', ClockAlert, 'toneSoft'],
  blocked: ['Blocked', Ban, 'toneError'],
  saving: ['Saving', null, 'toneSoft'],
  saved: ['Saved', Check, 'toneSuccess'],
  unsaved: ['Not saved', CircleAlert, 'toneError'],
} as const
export type StatusName = ConversionStatus | 'blocked' | 'saving' | 'saved' | 'unsaved'

export function Status({ is, label, className }: { is: StatusName; label?: string; className?: string | undefined }) {
  const [text, Icon, tone] = STATUS[is]
  return (
    <span className={cx(css.status, css[tone], className)}>
      {Icon ? <Icon size={16} strokeWidth={1.75} aria-hidden /> : <Spinner size={16} />}{label ?? text}
    </span>
  )
}

export const EmptyState = ({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) => (
  <div className={css.empty}><h2>{title}</h2>{children && <p>{children}</p>}{action}</div>
)

export const PlaceholderRows = ({ count = 4 }: { count?: number }) => (
  <div role="status"><span className="visually-hidden">Loading</span>
    {Array.from({ length: count }, (_, i) => <div key={i} className={css.placeholder} aria-hidden><i /><i /></div>)}
  </div>
)

/** `storyId` picks the cloth that the story's file also gets. */
export function Cover({ storyId, title, author, language, size, src }: {
  storyId?: string | undefined; title: string; author: string; language: 'en' | 'ar'; size: 'medium' | 'large' | 'fill'; src?: string | null
}) {
  return (
    <div aria-hidden className={cx(css.cover, css[size], css[`binding${storyId ? bindingOf(storyId) : 0}`], language === 'ar' ? css.rtl : css.ltr, title.length > 45 && css.longTitle)}>
      {src
        // A private image from our own API, so the image optimizer must not see it.
        ? <img src={src} alt="" /> 
        : <div className={css.coverText} lang={language}><b dir="auto">{title}</b><span dir="auto">{author}</span></div>}
    </div>
  )
}
export const coverSrc = (story: { id: string; coverVersion: string | null }) =>
  story.coverVersion && `/api/v1/stories/${story.id}/cover?v=${story.coverVersion}`

/** Keeps a name the writer typed from reordering the text around it. */
export const Name = ({ children, language }: { children: string; language?: 'en' | 'ar' }) => <bdi lang={language}>{children}</bdi>

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`
