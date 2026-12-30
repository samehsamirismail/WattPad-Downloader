'use client'
import { useId, useRef, useState, type FormEvent } from 'react'
import type { z } from 'zod'
import { ApiError } from '@app/shared/api-client'

type Values = Record<string, unknown>

/** Form behavior from DESIGN 8: check on leaving a field, clear when valid, keep input, move focus to the problem. */
export function useForm<V extends Values>(schema: z.ZodType, initial: V, send: (values: V) => Promise<unknown>) {
  const [values, setValues] = useState(initial)
  const [fields, setFields] = useState<Record<string, string>>({})
  const [error, setError] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const summary = useRef<HTMLDivElement>(null)
  const prefix = useId()
  const idOf = (name: string) => `${prefix}-${name}`

  const problems = (v: V): Record<string, string> => {
    const result = schema.safeParse(v)
    if (result.success) return {}
    const found: Record<string, string> = {}
    for (const i of result.error.issues) found[String(i.path[0] ?? 'form')] ??= i.message
    return found
  }
  const showProblems = (found: Record<string, string>) => {
    setFields(found)
    const names = Object.keys(found)
    // After React has drawn the messages.
    setTimeout(() => (names.length > 1 ? summary.current : document.getElementById(idOf(names[0] ?? '')))?.focus())
  }
  const set = <K extends keyof V & string>(name: K, value: V[K]) => {
    const next = { ...values, [name]: value }
    setValues(next)
    if (fields[name] && !problems(next)[name]) setFields(({ [name]: _, ...rest }) => rest)  
  }
  const check = (name: string) => {
    if (values[name] === initial[name]) return
    const message = problems(values)[name]
    if (message) setFields({ ...fields, [name]: message })
  }
  const submit = async (e?: FormEvent) => {
    e?.preventDefault()
    if (busy) return
    setError(null)
    const found = problems(values)
    if (Object.keys(found).length) return showProblems(found)
    setFields({})
    setBusy(true)
    try {
      await send(values)
    } catch (caught) {
      if (caught instanceof ApiError && caught.fields && Object.keys(caught.fields).some((f) => f in values)) showProblems(caught.fields)
      else setError(caught)
    } finally {
      setBusy(false)
    }
  }
  return {
    values, set, fields, error, setError, busy, submit, summary, idOf,
    text: (name: keyof V & string) => ({
      id: idOf(name), name, value: String(values[name] ?? ''), error: fields[name],
      onChange: (e: { target: { value: string } }) => set(name, e.target.value as V[typeof name]),
      onBlur: () => check(name),
    }),
    box: (name: keyof V & string) => ({
      id: idOf(name), name, checked: Boolean(values[name]), error: fields[name],
      onChange: (e: { target: { checked: boolean } }) => set(name, e.target.checked as V[typeof name]),
    }),
  }
}
export type Form = Pick<ReturnType<typeof useForm>, 'fields' | 'summary' | 'idOf' | 'error'>
