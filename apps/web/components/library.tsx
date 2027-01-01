'use client'
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { api } from '@app/shared/api-client'
import type { StoryItem, StoryList } from '@app/shared/schemas'
import { DeleteStoryDialog } from './delete-story.tsx'
import { Button, ButtonLink, Cover, coverSrc, cx, EmptyState, Name, PlaceholderRows, plural, Status } from './ui/basic.tsx'
import { SearchField } from './ui/fields.tsx'
import { Menu, useToast } from './ui/overlay.tsx'
import { Announce, ErrorNotice, PageTitle, When } from './ui/page.tsx'
import { OpenStart, WriteButton } from './write.tsx'
import css from './ui/ui.module.css'

export function Library({ first }: { first: StoryList }) {
  const [text, setText] = useState('')
  const [q, setQ] = useState('')
  const [deleting, setDeleting] = useState<StoryItem | null>(null)
  const toast = useToast()
  const client = useQueryClient()
  useEffect(() => {
    const timer = setTimeout(() => setQ(text.trim()), 300)
    return () => clearTimeout(timer)
  }, [text])
  const query = useInfiniteQuery({
    queryKey: ['stories', q],
    queryFn: ({ pageParam }) => api<StoryList>('GET', `/stories?${new URLSearchParams({ q, ...(pageParam && { cursor: pageParam }) })}`),
    initialPageParam: '',
    getNextPageParam: (last) => last.nextCursor,
    refetchOnMount: 'always',
    ...(q === '' && { initialData: { pages: [first], pageParams: [''] } }),
    placeholderData: (old) => old,
  })
  const items = query.data?.pages.flatMap((p) => p.items) ?? []
  const total = query.data?.pages[0]?.total ?? 0
  // Search appears once there are more than five stories, and stays while it is in use.
  const searchable = first.total > 5 || total > 5 || text !== ''

  return (
    <div className="stack">
      <div className="bar between"><PageTitle>Library</PageTitle>
        <div className="bar"><ButtonLink href="/stories/new">Bring in a story</ButtonLink><WriteButton className={css.wideOnly!} /></div></div>
      <OpenStart />
      {searchable && <SearchField label="Search by title" value={text} onChange={setText} />}
      <Announce>{q && !query.isFetching ? `${plural(total, 'story', 'stories')} found` : ''}</Announce>
      {query.isError && <ErrorNotice error={query.error} title="We couldn't load your stories" onRetry={() => void query.refetch()} />}
      {query.isPending && <PlaceholderRows />}
      {query.data && items.length === 0 && (q
        ? <EmptyState title={`No stories match “${q}”`} action={<Button onClick={() => setText('')}>Clear search</Button>} />
        : <EmptyState title="You have no stories yet" action={<WriteButton className={css.compactOnly!} />}>Start writing on an empty page, or bring in a story you have somewhere else.</EmptyState>)}
      {items.length > 0 && <ul className={css.rows}>{items.map((s) => <StoryRow key={s.id} story={s} onDelete={() => setDeleting(s)} />)}</ul>}
      {query.hasNextPage && <div><Button busy={query.isFetchingNextPage && 'Loading more'} onClick={() => void query.fetchNextPage()}>Show more stories</Button></div>}
      {deleting && <DeleteStoryDialog story={deleting} onClose={() => setDeleting(null)} onDeleted={() => {
        setDeleting(null); toast('Story deleted'); void client.invalidateQueries({ queryKey: ['stories'] })
      }} />}
    </div>
  )
}

function StoryRow({ story: s, onDelete }: { story: StoryItem; onDelete: () => void }) {
  const status = s.blocked ? 'blocked' : s.latestFile
  return (
    <li className={css.row}>
      <Cover title={s.title} author={s.authorName} language={s.language} size="small" src={coverSrc(s)} />
      <div className={css.rowMain}>
        <Link prefetch={false} href={`/stories/${s.id}/chapters`} className={cx(css.rowLink, 'story-item two-lines')} lang={s.language}><Name>{s.title}</Name></Link>
        <span className={css.detail}>{plural(s.chapterCount, 'chapter')}, edited <When at={s.updatedAt} />{s.published && !s.blocked && ', published'}</span>
        {status && <Status is={status} className={css.compactOnly} />}
      </div>
      <div className={css.rowEnd}>
        {status && <Status is={status} className={css.wideOnly} />}
        <Menu label={`More actions for ${s.title}`} items={[
          { label: 'Convert', href: `/stories/${s.id}/convert` },
          { label: 'Publish', href: `/stories/${s.id}/publish` },
          { label: 'Edit details', href: `/stories/${s.id}/details` },
          { label: 'Delete story', destructive: true, onSelect: onDelete },
        ]} />
      </div>
    </li>
  )
}
