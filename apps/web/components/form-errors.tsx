'use client'
import type { Form } from '@/lib/use-form'
import { Notice } from './ui/basic.tsx'
import { ErrorNotice } from './ui/page.tsx'

/** With two or more problems, a list that links to each field. */
export function FormSummary({ form }: { form: Form }) {
  const { summary, fields, idOf } = form
  const names = Object.keys(fields)
  if (names.length < 2) return null
  return (
    <div ref={summary} tabIndex={-1}>
      <Notice tone="danger" title={`${names.length} fields need another look`}>
        <ul>{names.map((n) => <li key={n}><a href={`#${idOf(n)}`}>{fields[n]}</a></li>)}</ul>
      </Notice>
    </div>
  )
}
/** A problem that belongs to no single field. It goes above the main button. */
export const FormError = ({ form }: { form: Form }) => <ErrorNotice error={form.error} />
