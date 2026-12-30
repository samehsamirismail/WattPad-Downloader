'use client'
import { useState } from 'react'
import { z } from 'zod'
import { api } from '@app/shared/api-client'
import { CodeSend, PasswordReset } from '@app/shared/schemas'
import { useForm } from '@/lib/use-form'
import { CodeStep, verifyCode } from './code-step.tsx'
import { FormError } from './form-errors.tsx'
import { Button } from './ui/basic.tsx'
import { PhoneField, TextField } from './ui/fields.tsx'

const SCHEMA = { email: PasswordReset, phone: z.object({ phone: CodeSend.options[1].shape.phone }) }

/** Asks for a new email or number and verifies it. The old one works until then (FR34). */
export function ContactForm({ kind, countries, guard, onDone }: {
  kind: 'email' | 'phone'; countries: string[]
  /** Lets account settings confirm the person first. */
  guard?: (action: () => Promise<unknown>) => Promise<unknown>
  onDone: () => void
}) {
  const [contact, setContact] = useState<{ email: string } | { phone: string } | null>(null)
  const send = (body: object) => api('POST', '/me/contact', body)
  const form = useForm(SCHEMA[kind], { [kind]: '' } as Record<string, string>, async (v) => {
    const value = (v[kind] ?? '').trim()
    const body = kind === 'email' ? { email: value.toLowerCase() } : { phone: value }
    await (guard ? guard(() => send(body)) : send(body))
    setContact(body)
  })
  if (contact) {
    return <CodeStep sentTo={Object.values(contact)[0] as string} resend={() => send(contact)}
      change={{ label: kind === 'email' ? 'Change email' : 'Change number', onClick: () => setContact(null) }}
      verify={async (code) => { await verifyCode({ purpose: 'contact', contact, code }); onDone() }} />
  }
  return (
    <form className="stack" noValidate onSubmit={(e) => void form.submit(e)}>
      {kind === 'email'
        ? <TextField label="Email" type="email" autoComplete="email" {...form.text('email')} />
        : <PhoneField label="Mobile number" countries={countries} id={form.idOf('phone')} error={form.fields.phone} onChange={(v) => form.set('phone', v)} />}
      <FormError form={form} />
      <Button submit look="primary" busy={form.busy && 'Sending your code'}>Send a code</Button>
    </form>
  )
}
