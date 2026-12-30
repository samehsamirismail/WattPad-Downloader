import type { Metadata } from 'next'
import { Users } from '@/components/admin/users'
import { Main } from '@/components/shell'
import { pageAdmin } from '@/lib/page'

export const metadata: Metadata = { title: 'Users' }

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await pageAdmin()
  const start = String((await searchParams).q ?? '')
  return <Main width="wide"><Users key={start} start={start} /></Main>
}
