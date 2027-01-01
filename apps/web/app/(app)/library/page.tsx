import type { Metadata } from 'next'
import { listStories } from '@app/core/stories'
import { Library } from '@/components/library'
import { Main } from '@/components/shell'
import { pageUser } from '@/lib/page'

export const metadata: Metadata = { title: 'Library' }

export default async function Page() {
  return <Main width="wide"><Library first={await listStories(await pageUser(), { q: '' })} /></Main>
}
