import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { FinishForm } from '@/components/finish-form'
import { Main } from '@/components/shell'
import { pageUser } from '@/lib/page'
import { signInOptions } from '@/lib/sign-in-options'

export const metadata: Metadata = { title: 'Finish creating your account' }

export default async function Page() {
  const user = await pageUser({ unfinished: true })
  if (user.hasProfile) redirect('/library')
  const { sms, countries } = signInOptions()
  return <Main width="form"><FinishForm needsContact={!user.email && !user.phone} sms={sms} countries={countries} /></Main>
}
