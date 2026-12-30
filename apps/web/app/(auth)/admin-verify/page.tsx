import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { MfaForm } from '@/components/mfa-form'
import { Main } from '@/components/shell'
import { maybeUser } from '@/lib/page'

export const metadata: Metadata = { title: 'Admin sign-in' }

export default async function Page() {
  if ((await maybeUser())?.role !== 'admin') notFound()
  return <Main width="form"><MfaForm /></Main>
}
