import type { Metadata } from 'next'
import { DetailsForm } from '@/components/details-form'
import { Main } from '@/components/shell'
import { PageTitle } from '@/components/ui/page'
import { pageUser } from '@/lib/page'

export const metadata: Metadata = { title: 'Bring in a story' }

export default async function Page() {
  const user = await pageUser()
  return <Main width="list"><div className="stack"><PageTitle>Bring in a story</PageTitle>
    <p>For a story you already have, on Wattpad or in a document. Fill in the details, then paste or upload its chapters.</p><DetailsForm displayName={user.displayName} /></div></Main>
}
