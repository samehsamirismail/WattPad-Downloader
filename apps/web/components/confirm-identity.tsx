'use client'
import { useRef, useState, type ReactNode } from 'react'
import { api, ApiError } from '@app/shared/api-client'
import { ConfirmPassword, type Me } from '@app/shared/schemas'
import { useForm } from '@/lib/use-form'
import { CodeStep, sendCode, verifyCode } from './code-step.tsx'
import { FormError } from './form-errors.tsx'
import { Button } from './ui/basic.tsx'
import { PasswordField } from './ui/fields.tsx'
import { Dialog, DialogActions } from './ui/overlay.tsx'
import { ErrorNotice } from './ui/page.tsx'

export type Guard = <T>(action: () => Promise<T>) => Promise<T>
/** Thrown when the person closes the dialog. Forms show nothing for it. */
export const canceled = (e: unknown) => e instanceof DOMException && e.name === 'AbortError'

/** Runs an action. If the server wants proof that it is still the same person, asks for it and runs the action again. */
export function useConfirmIdentity(me: Me): { guard: Guard; dialog: ReactNode } {
  const [open, setOpen] = useState(false)
  const waiting = useRef<{ yes: () => void; no: (e: unknown) => void } | null>(null)
  const guard: Guard = async (action) => {
    try { return await action() } catch (e) {
      if (!(e instanceof ApiError && e.code === 'RECENT_SIGN_IN_REQUIRED')) throw e
    }
    await new Promise<void>((yes, no) => { waiting.current = { yes, no }; setOpen(true) })
    return action()
  }
  const end = (ok: boolean) => {
    setOpen(false)
    if (ok) waiting.current?.yes()
    else waiting.current?.no(new DOMException('Canceled', 'AbortError'))
  }
  return { guard, dialog: open && <ConfirmIdentity me={me} onClose={() => end(false)} onConfirmed={() => end(true)} /> }
}

function ConfirmIdentity({ me, onClose, onConfirmed }: { me: Me; onClose: () => void; onConfirmed: () => void }) {
  const [step, setStep] = useState<'password' | 'ask' | 'code'>(me.email && me.methods.some((m) => m.provider === 'email') ? 'password' : 'ask')
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const send = () => sendCode({ purpose: 'confirm' })
  const begin = async () => {
    setBusy(true); setError(null)
    try { await send(); setStep('code') } catch (e) { setError(e) } finally { setBusy(false) }
  }
  const form = useForm(ConfirmPassword, { password: '' }, async (v) => { await api('POST', '/auth/confirm', v); onConfirmed() })
  return (
    <Dialog title="Confirm it's you" onClose={onClose}>
      {step === 'password' && <form className="stack" noValidate onSubmit={(e) => void form.submit(e)}>
        <p>Enter your password to make this change.</p>
        <PasswordField label="Password" autoComplete="current-password" autoFocus {...form.text('password')} />
        <FormError form={form} /><ErrorNotice error={error} />
        <div><Button look="quiet" busy={busy && 'Sending your code'} onClick={() => void begin()}>Send a code instead</Button></div>
        <DialogActions><Button onClick={onClose}>Cancel</Button><Button submit look="primary" busy={form.busy && 'Checking'}>Confirm</Button></DialogActions>
      </form>}
      {step === 'ask' && <>
        <p>We&apos;ll send a code to your {me.email ? 'email' : 'mobile number'}.</p><ErrorNotice error={error} />
        <DialogActions><Button onClick={onClose}>Cancel</Button><Button autoFocus look="primary" busy={busy && 'Sending your code'} onClick={() => void begin()}>Send a code</Button></DialogActions>
      </>}
      {step === 'code' && <>
        <CodeStep sentTo={me.email ?? me.phone ?? ''} resend={send} verify={async (code) => { await verifyCode({ purpose: 'confirm', code }); onConfirmed() }} />
        <DialogActions><Button onClick={onClose}>Cancel</Button></DialogActions>
      </>}
    </Dialog>
  )
}
