import Link from 'next/link'
import type { PublicStory } from '@app/core/published'
import { Cover, cx, Name, plural } from './ui/basic.tsx'
import css from './read.module.css'

export const publicCoverSrc = (s: { id: string; coverVersion: string | null }) =>
  s.coverVersion && `/api/v1/published/${s.id}/cover?v=${s.coverVersion}`

export const Shelf = ({ stories }: { stories: PublicStory[] }) => (
  <ul className={css.shelf}>{stories.map((s) => (
    <li key={s.id} className={css.item}>
      <Cover storyId={s.id} size="large" title={s.title} author={s.authorName} language={s.language} src={publicCoverSrc(s)} />
      <div className={css.about}>
        {/* A long list must not load every page in advance, because each one counts toward the rate limit. */}
        <Link prefetch={false} href={`/read/${s.id}`} className={cx(css.itemLink, 'story-item two-lines')} lang={s.language}><Name>{s.title}</Name></Link>
        <span className="small"><Name>{s.authorName}</Name></span>
        <span className="small soft">{plural(s.chapterCount, 'chapter')}, {plural(s.wordCount, 'word')}</span>
        {s.description && <p className={cx(css.blurb, 'two-lines')} lang={s.language}><Name>{s.description}</Name></p>}
      </div>
    </li>))}
  </ul>
)
