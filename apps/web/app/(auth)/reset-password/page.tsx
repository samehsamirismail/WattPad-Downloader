import type { Metadata } from 'next'
import { ResetFlow } from '@/components/reset-flow'
import { Main } from '@/components/shell'
import { pageUser } from '@/lib/page'

export const metadata: Metadata = { title: 'Reset your password' }

export default async function Page({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  const fresh = (await searchParams).step === 'new'
  if (fresh) await pageUser({ suspended: true })
  return <Main width="form"><ResetFlow start={fresh ? 'new' : 'email'} /></Main>
}
