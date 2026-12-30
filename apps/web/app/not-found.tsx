import type { Metadata } from 'next'
import { Header, Main } from '@/components/shell'
import { ButtonLink } from '@/components/ui/basic'
import { PageTitle } from '@/components/ui/page'

export const metadata: Metadata = { title: 'Page not found' }

export default function NotFound() {
  return <><Header /><Main width="list"><div className="stack"><PageTitle>Page not found</PageTitle>
    <p><ButtonLink href="/library">Go to your library</ButtonLink></p></div></Main></>
}
