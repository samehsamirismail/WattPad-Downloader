import type { Metadata } from 'next'
import { DetailsForm } from '@/components/details-form'
import { Main } from '@/components/shell'
import { PageTitle } from '@/components/ui/page'
import { pageUser } from '@/lib/page'

export const metadata: Metadata = { title: 'New story' }

export default async function Page() {
  const user = await pageUser()
  return <Main width="list"><div className="stack"><PageTitle>New story</PageTitle><DetailsForm displayName={user.displayName} /></div></Main>
}
