'use client'
import { useCallback, useEffect, useState } from 'react'
import { api, ApiError } from '@app/shared/api-client'
import { errorText } from '@app/shared/errors'
import { CODE_LENGTH } from '@app/shared/limits'
import { Button, Notice } from './ui/basic.tsx'
import { CodeField } from './ui/fields.tsx'
import { ErrorNotice, PageTitle } from './ui/page.tsx'

interface Setup { factorId: string; qr: string | null; secret: string | null }

/** The admin's second factor (SEC3). The first visit also sets up the authenticator app. */
export function MfaForm() {
  const [setup, setSetup] = useState<Setup | null>(null)
  const [code, setCode] = useState('')
  const [field, setField] = useState<string>()
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const load = useCallback(() => {
    api<Setup>('POST', '/auth/mfa/enroll', {}).then((s) => { setError(null); setSetup(s) }, setError)
  }, [])
  useEffect(load, [load])

  const verify = async (value: string) => {
    if (busy || !setup) return
    if (value.length !== CODE_LENGTH) return setField(`Enter the ${CODE_LENGTH} digits.`)
    setBusy(true); setError(null); setField(undefined)
    try {
      await api('POST', '/auth/mfa/verify', { factorId: setup.factorId, code: value })
      window.location.assign('/admin/reports')
    } catch (e) {
      setBusy(false)
      if (e instanceof ApiError && e.code === 'CODE_WRONG') setField(errorText('CODE_WRONG'))
      else setError(e)
    }
  }
  return (
    <form className="stack" noValidate onSubmit={(e) => { e.preventDefault(); void verify(code) }}>
      <PageTitle>{setup?.qr ? 'Set up your authenticator app' : 'Enter the code from your authenticator app'}</PageTitle>
      {setup?.qr && <>
        <p>Admin pages need a second factor. Scan this with an authenticator app, then enter the code it shows.</p>
        <img src={setup.qr} width={200} height={200} alt="QR code for your authenticator app" />
        <Notice tone="info" title="Can't scan it?">Enter this key in the app: <code>{setup.secret}</code></Notice>
      </>}
      {setup && <CodeField value={code} error={field} autoFocus onChange={(v) => { setCode(v); setField(undefined) }} onComplete={(v) => void verify(v)} />}
      <ErrorNotice error={error} {...(!setup && { onRetry: load })} />
      {setup && <Button submit look="primary" busy={busy && 'Checking your code'}>Verify</Button>}
    </form>
  )
}
