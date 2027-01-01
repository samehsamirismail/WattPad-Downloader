'use client'
import { Copy } from 'lucide-react'
import { useState } from 'react'
import { api } from '@app/shared/api-client'
import { ReportCreate } from '@app/shared/schemas'
import { useForm } from '@/lib/use-form'
import { FormError, FormSummary } from './form-errors.tsx'
import { Button } from './ui/basic.tsx'
import { Checkbox, TextArea, TextField } from './ui/fields.tsx'
import { useToast } from './ui/overlay.tsx'
import { PageTitle } from './ui/page.tsx'

/** S11, for anyone, without an account (FR37). */
export function ReportForm({ about = '' }: { about?: string }) {
  const toast = useToast()
  const [reference, setReference] = useState<string | null>(null)
  const form = useForm(ReportCreate, { name: '', email: '', description: about, goodFaith: false }, async (v) => {
    setReference((await api<{ reference: string }>('POST', '/reports', v)).reference)
    window.scrollTo(0, 0)
  })
  if (reference) {
    return <div className="stack" key="sent"><PageTitle>We received your report</PageTitle>
      <p>Keep this reference number:</p>
      <div className="bar"><strong className="reference">{reference}</strong>
        <Button onClick={() => void navigator.clipboard.writeText(reference).then(() => toast('Reference number copied'))}><Copy size={20} aria-hidden />Copy</Button></div>
      <p>We read every report. If we need more details, we write to the email you gave. If the claim is right, we block the story so nobody can read, convert or download it here.</p>
    </div>
  }
  return (
    <form className="stack" noValidate onSubmit={(e) => void form.submit(e)}>
      <PageTitle>Report misuse</PageTitle>
      <p>Tell us if someone is using your story here without permission. You don&apos;t need an account.</p>
      <FormSummary form={form} />
      <TextField label="Your name" autoComplete="name" dir="auto" {...form.text('name')} />
      <TextField label="Email" type="email" autoComplete="email" {...form.text('email')} />
      <TextArea label="Your work" dir="auto" max={5000} help="Give the title, where it was first published, and what you think was copied." {...form.text('description')} />
      <Checkbox {...form.box('goodFaith')}>I believe in good faith that this use is not allowed by the owner of the work, and what I wrote here is accurate.</Checkbox>
      <FormError form={form} />
      <Button submit full look="primary" busy={form.busy && 'Sending your report'}>Send report</Button>
    </form>
  )
}
