import type { Metadata } from 'next'
import { getMe, listSessions } from '@app/core/account'
import { Account } from '@/components/account'
import { Main } from '@/components/shell'
import { pageUser } from '@/lib/page'
import { signInOptions } from '@/lib/sign-in-options'

export const metadata: Metadata = { title: 'Account' }

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await pageUser()
  const { problem, added } = await searchParams
  const [me, sessions] = await Promise.all([getMe(user), listSessions(user)])
  return <Main width="list"><Account me={me} sessions={sessions} options={signInOptions()} problem={problem} added={added === '1'} /></Main>
}
