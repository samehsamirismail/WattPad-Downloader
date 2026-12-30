'use client'
import Link from 'next/link'
import { useState } from 'react'
import { api } from '@app/shared/api-client'
import { PasswordReset, PasswordUpdate } from '@app/shared/schemas'
import { goNext } from '@/lib/go'
import { useForm } from '@/lib/use-form'
import { CodeStep, verifyCode } from './code-step.tsx'
import { FormError } from './form-errors.tsx'
import { PASSWORD_HELP } from './sign-in-flow.tsx'
import { Button, Notice } from './ui/basic.tsx'
import { PasswordField, TextField } from './ui/fields.tsx'
import { PageTitle } from './ui/page.tsx'

/** S4: email, code, new password. */
export function ResetFlow({ start }: { start: 'email' | 'new' }) {
  const [step, setStep] = useState<'email' | 'code' | 'new' | 'done'>(start)
  const [email, setEmail] = useState('')
  const ask = useForm(PasswordReset, { email: '' }, async (v) => {
    await api('POST', '/auth/password/reset', v)
    setEmail(v.email.trim().toLowerCase())
    setStep('code')
  })
  const change = useForm(PasswordUpdate, { password: '' }, async (v) => {
    await api('POST', '/auth/password/update', v)
    setStep('done')
  })
  if (step === 'code') {
    return <div className="stack"><PageTitle>Enter your code</PageTitle>
      <CodeStep sentTo={email} note="If this email has an account, we've sent a code." change={{ label: 'Change email', onClick: () => setStep('email') }}
        resend={() => api('POST', '/auth/password/reset', { email })}
        verify={async (code) => {
          const { next } = await verifyCode({ purpose: 'reset', email, code })
          if (next === 'new_password') setStep('new'); else goNext(next)
        }} /></div>
  }
  if (step === 'done') {
    return <div className="stack"><PageTitle>Your password is changed</PageTitle>
      <Notice tone="success">You are signed in here. Other devices were signed out.</Notice>
      <p><Button look="primary" onClick={() => goNext('library')}>Go to your library</Button></p></div>
  }
  if (step === 'new') {
    return <form className="stack" noValidate onSubmit={(e) => void change.submit(e)}>
      <PageTitle>Choose a new password</PageTitle>
      <PasswordField label="New password" help={PASSWORD_HELP} autoComplete="new-password" {...change.text('password')} />
      <FormError form={change} />
      <Button submit full look="primary" busy={change.busy && 'Saving your password'}>Save new password</Button>
    </form>
  }
  return (
    <form className="stack" noValidate onSubmit={(e) => void ask.submit(e)}>
      <PageTitle>Reset your password</PageTitle>
      <TextField label="Email" type="email" autoComplete="username" {...ask.text('email')} />
      <FormError form={ask} />
      <Button submit full look="primary" busy={ask.busy && 'Sending your code'}>Send a code</Button>
      <p><Link href="/sign-in">Back to sign in</Link></p>
    </form>
  )
}
