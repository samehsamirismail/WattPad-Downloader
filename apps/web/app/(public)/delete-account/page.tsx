import type { Metadata } from 'next'
import Link from 'next/link'
import { getMe } from '@app/core/account'
import { Main } from '@/components/shell'
import { ButtonLink } from '@/components/ui/basic'
import { PageTitle } from '@/components/ui/page'
import { DeleteAccount, DELETION_TERMS } from '@/components/your-data'
import { maybeUser } from '@/lib/page'

export const metadata: Metadata = { title: 'Delete account' }

/** S13. Also the public address that the app stores ask for (FR36). */
export default async function Page({ searchParams }: { searchParams: Promise<{ done?: string }> }) {
  const user = await maybeUser()
  if ((await searchParams).done && !user) {
    return <Main width="reading"><div className="prose"><PageTitle>Your account is being deleted</PageTitle>
      <p>You are signed out on every device. {DELETION_TERMS}</p></div></Main>
  }
  return (
    <Main width="reading"><div className="stack">
      <div className="prose">
        <PageTitle>Delete account</PageTitle>
        <p>Deleting your account removes your profile, sign-in methods, stories, chapters, covers and files.</p>
        <p>{DELETION_TERMS} You can&apos;t undo it.</p>
        <p>Want to keep your work? <Link href="/account">Request a copy</Link> first and download it before you delete the account.</p>
      </div>
      {user ? <DeleteAccount me={await getMe(user)} />
        : <><p>Sign in first, so we know the account is yours.</p><div><ButtonLink look="primary" href="/sign-in?next=/delete-account">Sign in to delete your account</ButtonLink></div></>}
    </div></Main>
  )
}
