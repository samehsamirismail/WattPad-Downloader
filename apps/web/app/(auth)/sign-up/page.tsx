import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { Main } from '@/components/shell'
import { SignInFlow } from '@/components/sign-in-flow'
import { StartNote } from '@/components/write'
import { maybeUser } from '@/lib/page'
import { signInOptions } from '@/lib/sign-in-options'

export const metadata: Metadata = { title: 'Create account' }

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (await maybeUser()) redirect('/library')
  const { problem, next } = await searchParams
  return <Main width="form"><div className="stack"><StartNote /><SignInFlow mode="up" options={signInOptions()} {...(problem && { problem })} {...(next && { next })} /></div></Main>
}
