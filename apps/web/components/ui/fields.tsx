'use client'
import { CircleAlert, Eye, EyeOff, Search, X } from 'lucide-react'
import { useEffect, useId, useState, type ComponentProps, type ReactNode } from 'react'
import { CODE_LENGTH } from '@app/shared/limits'
import { cx, IconButton } from './basic.tsx'
import css from './ui.module.css'

interface Shared { label: string; help?: ReactNode; optional?: boolean; error?: string | undefined; id?: string }

export const FieldError = ({ id, children }: { id?: string; children: string | undefined }) =>
  children ? <p className={css.error} id={id}><CircleAlert size={16} aria-hidden />{children}</p> : null

function Field({ id, label, help, optional, error, children }: Shared & { id: string; children: ReactNode }) {
  return (
    <div className={css.field}>
      <label className={css.label} htmlFor={id}>{label}{optional && <span className={css.optional}> (optional)</span>}</label>
      {help && <p className={css.help} id={`${id}-help`}>{help}</p>}
      {children}
      <FieldError id={`${id}-error`}>{error}</FieldError>
    </div>
  )
}
const described = (id: string, p: Shared) => ({
  id, 'aria-invalid': p.error ? true : undefined,
  'aria-describedby': cx(p.help ? `${id}-help` : '', p.error ? `${id}-error` : '') || undefined,
})
function useFieldId(given?: string) {
  const made = useId()
  return given ?? made
}

export function TextField({ label, help, optional, error, id: given, max, className, ...input }: Shared & { max?: number } & ComponentProps<'input'>) {
  const id = useFieldId(given)
  const left = max ? max - Array.from(String(input.value ?? '')).length : Infinity
  return (
    <Field {...{ id, label, help, error }} {...(optional && { optional })}>
      <input className={cx(css.input, className)} {...described(id, { label, help, error })} {...input} />
      {max && left < max * 0.1 && <p className={css.help}>{left >= 0 ? `${left} characters left` : `${-left} characters too many`}</p>}
    </Field>
  )
}

export function TextArea({ label, help, optional, error, id: given, max, ...input }: Shared & { max?: number } & ComponentProps<'textarea'>) {
  const id = useFieldId(given)
  const left = max ? max - Array.from(String(input.value ?? '')).length : Infinity
  return (
    <Field {...{ id, label, help, error }} {...(optional && { optional })}>
      <textarea className={css.input} rows={4} {...described(id, { label, help, error })} {...input} />
      {max && left < max * 0.1 && <p className={css.help}>{left >= 0 ? `${left} characters left` : `${-left} characters too many`}</p>}
    </Field>
  )
}

export function PasswordField({ label, help, error, id: given, ...input }: Shared & ComponentProps<'input'>) {
  const id = useFieldId(given)
  const [shown, setShown] = useState(false)
  return (
    <Field {...{ id, label, help, error }}>
      <div className={css.withButton}>
        <input className={css.input} type={shown ? 'text' : 'password'} {...described(id, { label, help, error })} {...input} />
        <IconButton label={shown ? 'Hide password' : 'Show password'} aria-pressed={shown} onClick={() => setShown(!shown)}>
          {shown ? <EyeOff size={20} /> : <Eye size={20} />}
        </IconButton>
      </div>
    </Field>
  )
}

/** Country codes offered first. D6 keeps +966 as the default. */
const COUNTRIES = [['+966', 'SA'], ['+971', 'AE'], ['+965', 'KW'], ['+974', 'QA'], ['+973', 'BH'], ['+968', 'OM'], ['+20', 'EG'], ['+962', 'JO'], ['+44', 'GB'], ['+1', 'US']] as const

export function PhoneField({ label, error, id: given, onChange, countries, ...input }:
  Shared & Omit<ComponentProps<'input'>, 'onChange' | 'value'> & { onChange: (full: string) => void; countries?: string[] }) {
  const id = useFieldId(given)
  const offered = COUNTRIES.filter(([c]) => !countries || countries.includes(c))
  const [country, setCountry] = useState<string>(offered[0]?.[0] ?? '+966')
  const [local, setLocal] = useState('')
  const change = (c: string, n: string) => {
    setCountry(c); setLocal(n)
    // People often type the leading zero they use inside the country.
    const digits = n.replace(/\D/g, '').replace(/^0+/, '')
    onChange(digits ? `${c}${digits}` : '')
  }
  return (
    <Field {...{ id, label, error }}>
      <div className={css.phone}>
        <select className={css.input} aria-label="Country code" value={country} onChange={(e) => change(e.target.value, local)}>
          {offered.map(([c, n]) => <option key={c} value={c}>{n} {c}</option>)}
        </select>
        <input className={css.input} type="tel" inputMode="tel" autoComplete="tel-national" value={local} {...described(id, { label, error })} {...input}
          onChange={(e) => change(country, e.target.value)} />
      </div>
    </Field>
  )
}

export function SearchField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className={cx(css.withButton, css.withIcon)} role="search">
      <Search size={20} aria-hidden />
      <input className={css.input} type="text" enterKeyHint="search" dir="auto" aria-label={label} placeholder={label} value={value} onChange={(e) => onChange(e.target.value)} />
      {value && <IconButton label="Clear search" onClick={() => onChange('')}><X size={20} /></IconButton>}
    </div>
  )
}

/** One field for all six digits, so pasting and autofill work (DESIGN 6.4). */
export function CodeField({ label = 'Code', error, value, onChange, onComplete, ...input }:
  Omit<Shared, 'label'> & { label?: string; value: string; onChange: (v: string) => void; onComplete?: (v: string) => void } & Omit<ComponentProps<'input'>, 'onChange' | 'value'>) {
  const id = useFieldId()
  return (
    <Field {...{ id, label, error }}>
      <input className={cx(css.input, css.code)} inputMode="numeric" autoComplete="one-time-code" maxLength={CODE_LENGTH + 4}
        value={value} {...described(id, { label, error })} {...input}
        onChange={(e) => {
          const code = e.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH)
          onChange(code)
          if (code.length === CODE_LENGTH && code !== value) onComplete?.(code)
        }} />
    </Field>
  )
}

/** Counts down to the next code. Only the end is announced (DESIGN 12.2). */
export function useCountdown(until: number | null): number {
  const [now, setNow] = useState(() => Date.now())
  const left = until ? Math.max(0, Math.ceil((until - now) / 1000)) : 0
  const running = left > 0
  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [running, until])
  return left
}

export function Checkbox({ children, error, id: given, ...input }: { children: ReactNode; error?: string | undefined } & ComponentProps<'input'>) {
  const id = useFieldId(given)
  return (
    <div>
      <label className={css.choice}>
        <input type="checkbox" id={id} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} {...input} />
        <span>{children}</span>
      </label>
      <FieldError id={`${id}-error`}>{error}</FieldError>
    </div>
  )
}

interface Choice<T extends string> { value: T; label: string; help?: string }
interface GroupProps<T extends string> {
  legend: string; name: string; value: T | null; options: readonly Choice<T>[]; onChange: (v: T) => void; error?: string | undefined; id?: string
}
export function RadioGroup<T extends string>({ look = 'plain', legend, name, value, options, onChange, error, id: given }:
  GroupProps<T> & { look?: 'plain' | 'cards' | 'segments' }) {
  const id = useFieldId(given)
  const radio = (o: Choice<T>, i: number) =>
    <input type="radio" id={i === 0 ? id : undefined} name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} />
  return (
    <fieldset className={css.field} aria-describedby={error ? `${id}-error` : undefined}>
      <legend className={css.label}>{legend}</legend>
      <div className={look === 'cards' ? css.options : look === 'segments' ? css.segments : undefined}>
        {options.map((o, i) => look === 'cards'
          ? <label key={o.value} className={css.option}>{radio(o, i)}<span><strong>{o.label}</strong>{o.help}</span></label>
          : <label key={o.value} className={look === 'plain' ? css.choice : undefined}>{radio(o, i)}<span>{o.label}</span></label>)}
      </div>
      <FieldError id={`${id}-error`}>{error}</FieldError>
    </fieldset>
  )
}
