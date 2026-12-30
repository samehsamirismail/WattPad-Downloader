'use client'
import { useEffect, useState } from 'react'
import { api, ApiError } from '@app/shared/api-client'
import { errorText } from '@app/shared/errors'
import { CODE_LENGTH, RESEND_SECONDS } from '@app/shared/limits'
import { Button } from './ui/basic.tsx'
import { CodeField, useCountdown } from './ui/fields.tsx'
import { Announce, ErrorNotice } from './ui/page.tsx'

/** Hides most of an address, for example l•••@example.com. */
export const maskAddress = (a: string) =>
  a.includes('@') ? a.replace(/^(.)[^@]*/, '$1•••') : `${a.slice(0, 4)}•••${a.slice(-2)}`

/** S3: enter a code, or send a new one once the wait is over. */
export function CodeStep({ sentTo, note, resend, verify, change }: {
  sentTo: string; note?: string
  resend: () => Promise<unknown>
  verify: (code: string) => Promise<void>
  change?: { label: string; onClick: () => void }
}) {
  const [code, setCode] = useState('')
  const [field, setField] = useState<string>()
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const [until, setUntil] = useState<number | null>(null)
  useEffect(() => setUntil(Date.now() + RESEND_SECONDS * 1000), []) // eslint-disable-line react-hooks/set-state-in-effect
  const left = useCountdown(until)

  const check = async (value: string) => {
    if (busy) return
    setError(null)
    if (value.length !== CODE_LENGTH) return setField(`Enter the ${CODE_LENGTH} digits.`)
    setField(undefined)
    setBusy(true)
    try {
      await verify(value)
    } catch (e) {
      setBusy(false)
      if (e instanceof ApiError && (e.code === 'CODE_WRONG' || e.code === 'CODE_EXPIRED')) setField(errorText(e.code))
      else setError(e)
    }
  }
  const again = async () => {
    setError(null); setField(undefined); setCode('')
    try {
      await resend()
      setUntil(Date.now() + RESEND_SECONDS * 1000)
    } catch (e) {
      setError(e)
      if (e instanceof ApiError && e.retryAt) setUntil(new Date(e.retryAt).getTime())
    }
  }
  return (
    <form className="stack" noValidate onSubmit={(e) => { e.preventDefault(); void check(code) }}>
      <p>{note ?? <>We sent a code to <bdi>{maskAddress(sentTo)}</bdi>.</>}</p>
      <CodeField value={code} error={field} autoFocus readOnly={busy}
        onChange={(v) => { setCode(v); setField(undefined) }} onComplete={(v) => void check(v)} />
      <ErrorNotice error={error} />
      <Button submit look="primary" busy={busy && 'Checking your code'}>Verify</Button>
      <div className="bar">
        {left > 0
          ? <p className="soft">Send a new code in <span className="visually-hidden">{left} seconds</span><span aria-hidden>{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span></p>
          : <Button look="quiet" onClick={() => void again()}>Send a new code</Button>}
        {change && <Button look="quiet" onClick={change.onClick}>{change.label}</Button>}
      </div>
      <Announce>{until && left === 0 ? 'You can send a new code now.' : ''}</Announce>
      {busy && <span className="visually-hidden" role="status">Checking your code</span>}
    </form>
  )
}
export const sendCode = (body: object) => api('POST', '/auth/code/send', body)
export const verifyCode = (body: object) => api<{ next: string }>('POST', '/auth/code/verify', body)
