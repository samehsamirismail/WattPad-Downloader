'use client'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { api } from '@app/shared/api-client'
import { FinishAccount } from '@app/shared/schemas'
import { goNext } from '@/lib/go'
import { useForm } from '@/lib/use-form'
import { ContactForm } from './contact-form.tsx'
import { FormError, FormSummary } from './form-errors.tsx'
import { ConsentBoxes } from './sign-in-flow.tsx'
import { SignOutButton } from './sign-out.tsx'
import { Button } from './ui/basic.tsx'
import { PageTitle } from './ui/page.tsx'

/** The one extra step for people who arrive through Facebook, Apple or a mobile number (FR3, FR9). */
export function FinishForm({ needsContact, sms, countries }: { needsContact: boolean; sms: boolean; countries: string[] }) {
  const router = useRouter()
  const [kind, setKind] = useState<'email' | 'phone'>('email')
  const form = useForm(FinishAccount, { ageConfirmed: false, termsAccepted: false }, async (v) => {
    goNext((await api<{ next: string }>('POST', '/auth/complete', v)).next)
  })
  return (
    <div className="stack">
      <PageTitle>Finish creating your account</PageTitle>
      {needsContact ? <>
        <p>Add an email{sms && ' or mobile number'}, so you can always get back into your account.</p>
        <ContactForm key={kind} kind={kind} countries={countries} onDone={() => router.refresh()} />
        {sms && <Button look="quiet" onClick={() => setKind(kind === 'email' ? 'phone' : 'email')}>
          {kind === 'email' ? 'Use a mobile number' : 'Use an email'}</Button>}
      </> : (
        <form className="stack" noValidate onSubmit={(e) => void form.submit(e)}>
          <FormSummary form={form} /><ConsentBoxes form={form} /><FormError form={form} />
          <Button submit full look="primary" busy={form.busy && 'Creating your account'}>Create account</Button>
        </form>
      )}
      <div><SignOutButton look="secondary" /></div>
    </div>
  )
}
