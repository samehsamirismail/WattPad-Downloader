import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { Main } from '@/components/shell'
import { SignInFlow } from '@/components/sign-in-flow'
import { maybeUser } from '@/lib/page'
import { signInOptions } from '@/lib/sign-in-options'

export const metadata: Metadata = { title: 'Sign in' }

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (await maybeUser()) redirect('/library')
  const { problem, next } = await searchParams
  return <Main width="form"><SignInFlow mode="in" options={signInOptions()} {...(problem && { problem })} {...(next && { next })} /></Main>
}
