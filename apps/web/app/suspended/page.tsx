import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { getMe } from '@app/core/account'
import { Header, Main } from '@/components/shell'
import { Notice } from '@/components/ui/basic'
import { PageTitle } from '@/components/ui/page'
import { DataCopy, DeleteAccount, DELETION_TERMS } from '@/components/your-data'
import { contactAddress } from '@/lib/contact'
import { pageUser } from '@/lib/page'

export const metadata: Metadata = { title: 'Account suspended' }

export default async function Page() {
  const user = await pageUser({ suspended: true })
  if (user.status !== 'suspended') redirect('/library')
  return <>
    <Header bare user={user} />
    <Main width="reading"><div className="stack-loose">
      <div className="stack"><PageTitle>Your account is suspended</PageTitle>
        <Notice tone="danger">You can&apos;t use your stories while the account is suspended. If you think this is a mistake, write to <a href={`mailto:${contactAddress()}`}>{contactAddress()}</a>.</Notice></div>
      <section className="stack"><h2>Your data</h2><DataCopy label="Request a copy of your data" /></section>
      <section className="stack"><h2>Delete account</h2><p>{DELETION_TERMS}</p><DeleteAccount me={await getMe(user)} /></section>
    </div></Main>
  </>
}
