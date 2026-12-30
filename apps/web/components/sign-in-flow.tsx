'use client'
import Link from 'next/link'
import { useState } from 'react'
import { z } from 'zod'
import { api } from '@app/shared/api-client'
import { MIN_PASSWORD, WORDING } from '@app/shared/limits'
import { CodeSend, SignIn, SignUp } from '@app/shared/schemas'
import { goNext } from '@/lib/go'
import { useForm } from '@/lib/use-form'
import { CodeStep, sendCode, verifyCode } from './code-step.tsx'
import { FormError, FormSummary } from './form-errors.tsx'
import { SocialButtons, type Social } from './social-buttons.tsx'
import { Button, Notice } from './ui/basic.tsx'
import { Checkbox, PasswordField, PhoneField, TextField } from './ui/fields.tsx'
import { ErrorNotice, PageTitle } from './ui/page.tsx'
import css from './auth.module.css'

interface Options { social: Social[]; sms: boolean; countries: string[] }
type Step = { at: 'form' } | { at: 'phone' } | { at: 'code'; email: string; password?: string } | { at: 'phoneCode'; phone: string }

export const PASSWORD_HELP = `At least ${MIN_PASSWORD} characters. A few unrelated words work well.`
const PROBLEMS: Record<string, string> = {
  link: 'An account already uses this email. Sign in the way you usually do, then add this method in account settings.',
  provider: "That service isn't responding. Try another way to sign in.",
}

export function ConsentBoxes({ form }: { form: { box: (name: 'ageConfirmed' | 'termsAccepted') => object } }) {
  return (
    <div>
      <Checkbox {...form.box('ageConfirmed')}>{WORDING.age.text}</Checkbox>
      <Checkbox {...form.box('termsAccepted')}>
        I accept the <Link href="/terms" target="_blank">terms</Link> and the <Link href="/privacy" target="_blank">privacy policy</Link>
      </Checkbox>
    </div>
  )
}

/** S2 and S3 for both signing in and creating an account. */
export function SignInFlow({ mode, options, problem, next }: { mode: 'in' | 'up'; options: Options; problem?: string; next?: string }) {
  const [step, setStep] = useState<Step>({ at: 'form' })
  const [error, setError] = useState<unknown>(null)
  const back = () => setStep({ at: 'form' })

  if (step.at === 'code') {
    return <div className="stack"><PageTitle>Enter your code</PageTitle>
      <CodeStep sentTo={step.email} change={{ label: 'Change email', onClick: back }}
        resend={() => sendCode({ purpose: 'sign_up', email: step.email })}
        verify={async (code) => goNext((await verifyCode({ purpose: 'sign_up', email: step.email, code, password: step.password })).next, next)} /></div>
  }
  if (step.at === 'phoneCode') {
    return <div className="stack"><PageTitle>Enter your code</PageTitle>
      <CodeStep sentTo={step.phone} change={{ label: 'Change number', onClick: () => setStep({ at: 'phone' }) }}
        resend={() => sendCode({ purpose: 'phone', phone: step.phone })}
        verify={async (code) => goNext((await verifyCode({ purpose: 'phone', phone: step.phone, code })).next, next)} /></div>
  }
  if (step.at === 'phone') return <PhoneStep countries={options.countries} onBack={back} onSent={(phone) => setStep({ at: 'phoneCode', phone })} />

  return (
    <div className="stack">
      <PageTitle>{mode === 'in' ? 'Sign in' : 'Create your account'}</PageTitle>
      {problem && PROBLEMS[problem] && <Notice tone="danger">{PROBLEMS[problem]}</Notice>}
      {(options.social.length > 0 || options.sms) && <>
        <SocialButtons providers={options.social} sms={options.sms} onPhone={() => setStep({ at: 'phone' })} onError={setError} />
        <ErrorNotice error={error} />
        <div className={css.or}>or</div>
      </>}
      {mode === 'in'
        ? <SignInForm next={next} onCode={(email, password) => setStep({ at: 'code', email, password })} />
        : <SignUpForm onCode={(email, password) => setStep({ at: 'code', email, password })} />}
      <p>{mode === 'in'
        ? <>New here? <Link href="/sign-up">Create account</Link></>
        : <>Already have an account? <Link href="/sign-in">Sign in</Link></>}</p>
    </div>
  )
}

type OnCode = (email: string, password: string) => void

function SignInForm({ onCode, next }: { onCode: OnCode; next?: string | undefined }) {
  const form = useForm(SignIn, { email: '', password: '' }, async (v) => {
    const answer = await api<{ next: string }>('POST', '/auth/sign-in', v)
    if (answer.next === 'code') onCode(v.email.trim().toLowerCase(), v.password)
    else goNext(answer.next, next)
  })
  return (
    <form className="stack" noValidate onSubmit={(e) => void form.submit(e)}>
      <FormSummary form={form} />
      <TextField label="Email" type="email" autoComplete="username" {...form.text('email')} />
      <PasswordField label="Password" autoComplete="current-password" {...form.text('password')} />
      <p><Link href="/reset-password">Reset your password</Link></p>
      <FormError form={form} />
      <Button submit full look="primary" busy={form.busy && 'Signing in'}>Sign in</Button>
    </form>
  )
}

function SignUpForm({ onCode }: { onCode: OnCode }) {
  const form = useForm(SignUp, { email: '', password: '', ageConfirmed: false, termsAccepted: false }, async (v) => {
    await api('POST', '/auth/sign-up', v)
    onCode(v.email.trim().toLowerCase(), v.password)
  })
  return (
    <form className="stack" noValidate onSubmit={(e) => void form.submit(e)}>
      <FormSummary form={form} />
      <TextField label="Email" type="email" autoComplete="username" {...form.text('email')} />
      <PasswordField label="Password" help={PASSWORD_HELP} autoComplete="new-password" {...form.text('password')} />
      <ConsentBoxes form={form} />
      <FormError form={form} />
      <Button submit full look="primary" busy={form.busy && 'Creating your account'}>Create account</Button>
    </form>
  )
}

const PhoneOnly = z.object({ phone: CodeSend.options[1].shape.phone })
function PhoneStep({ countries, onBack, onSent }: { countries: string[]; onBack: () => void; onSent: (phone: string) => void }) {
  const form = useForm(PhoneOnly, { phone: '' }, async ({ phone }) => {
    await sendCode({ purpose: 'phone', phone })
    onSent(phone)
  })
  return (
    <form className="stack" noValidate onSubmit={(e) => void form.submit(e)}>
      <PageTitle>Continue with mobile number</PageTitle>
      <PhoneField label="Mobile number" countries={countries} id={form.idOf('phone')} error={form.fields.phone} onChange={(v) => form.set('phone', v)} />
      <FormError form={form} />
      <Button submit full look="primary" busy={form.busy && 'Sending your code'}>Send a code</Button>
      <Button look="quiet" onClick={onBack}>Use another way</Button>
    </form>
  )
}
