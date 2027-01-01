import type { Metadata } from 'next'
import { listPublished } from '@app/core/published'
import { Shelf } from '@/components/shelf'
import { Main } from '@/components/shell'
import { ButtonLink, EmptyState } from '@/components/ui/basic'
import { PageTitle } from '@/components/ui/page'

export const metadata: Metadata = { title: 'Read', description: 'Stories that writers have published here.' }

export default async function Page({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const page = Math.min(Math.max(Math.trunc(Number((await searchParams).page)) || 1, 1), 10_000)
  const { items, more } = await listPublished(page, 24)
  return (
    <Main width="wide"><div className="stack">
      <PageTitle>Read</PageTitle>
      <p>Stories that writers published here, newest first.</p>
      {items.length > 0 ? <Shelf stories={items} />
        : page === 1 ? <EmptyState title="No published stories yet" action={<ButtonLink look="primary" href="/library">Write the first one</ButtonLink>} />
          : <EmptyState title="There are no more stories" />}
      {(page > 1 || more) && <nav className="bar" aria-label="Pages">
        {page > 1 && <ButtonLink href={`/read?page=${page - 1}`}>Newer stories</ButtonLink>}
        {more && <ButtonLink href={`/read?page=${page + 1}`}>Older stories</ButtonLink>}
      </nav>}
    </div></Main>
  )
}
