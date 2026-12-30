'use client'
import type { ReactNode } from 'react'
import { Reason } from '@app/shared/schemas'
import { useForm } from '@/lib/use-form'
import { FormError } from '../form-errors.tsx'
import { Button } from '../ui/basic.tsx'
import { TextArea } from '../ui/fields.tsx'
import { Dialog, DialogActions } from '../ui/overlay.tsx'

/** Every admin action needs a reason, which goes to the activity log. */
export function ReasonDialog({ title, children, confirm, destructive, onClose, onConfirm }: {
  title: string; children: ReactNode; confirm: string; destructive?: boolean; onClose: () => void; onConfirm: (reason: string) => Promise<unknown>
}) {
  const form = useForm(Reason, { reason: '' }, (v) => onConfirm(v.reason))
  return (
    <Dialog title={title} onClose={onClose}>
      <form className="stack" noValidate onSubmit={(e) => void form.submit(e)}>
        <p>{children}</p>
        <TextArea label="Reason" max={1000} autoFocus {...form.text('reason')} />
        <FormError form={form} />
        <DialogActions><Button onClick={onClose}>Cancel</Button>
          <Button submit look={destructive ? 'destructive' : 'primary'} busy={form.busy && 'One moment'}>{confirm}</Button></DialogActions>
      </form>
    </Dialog>
  )
}
