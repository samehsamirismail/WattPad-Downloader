'use client'
import { WORDING } from '@app/shared/limits'
import type { Story } from '@app/shared/schemas'
import { RadioGroup } from './ui/fields.tsx'
import { When } from './ui/page.tsx'

export type Rights = 'author' | 'permission'
const OPTIONS = [{ value: 'author', label: WORDING.rights.author }, { value: 'permission', label: WORDING.rights.permission }] as const

/** Nothing is preselected. After the first conversion it becomes plain text with the date (DESIGN 8.1). */
export function RightsField({ value, saved, onChange, error, id }: {
  value: Rights | null; saved?: Story | undefined; onChange: (v: Rights) => void; error?: string | undefined; id?: string
}) {
  if (saved?.rightsLocked && saved.rights) {
    return <div className="stack-tight"><h2 className="visually-hidden">Who wrote this story?</h2>
      <p>You confirmed “{WORDING.rights[saved.rights.choice]}” on <When at={saved.rights.at} />.</p></div>
  }
  return <RadioGroup legend="Who wrote this story?" name="rights" value={value} options={OPTIONS} onChange={onChange} error={error} {...(id && { id })} />
}
