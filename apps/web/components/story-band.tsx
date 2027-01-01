import { ChevronLeft } from 'lucide-react'
import Link from 'next/link'
import type { Story } from '@app/shared/schemas'
import { NavLink } from './nav-link.tsx'
import { Cover, coverSrc, Name } from './ui/basic.tsx'
import { PageTitle } from './ui/page.tsx'
import { shellCss as css } from './shell.tsx'

/** The band at the top of a story, with its cover, title and tabs. */
export function StoryBand({ story: s }: { story: Story }) {
  return (
    <div className={css.band}>
      <div className={css.bandIn}>
        <div className={css.bandCover}><Cover storyId={s.id} title={s.title} author={s.authorName} language={s.language} size="medium" src={coverSrc(s)} /></div>
        <div className={css.bandText}>
          <Link className={css.back} href="/library"><ChevronLeft size={20} strokeWidth={1.75} aria-hidden />Library</Link>
          <PageTitle className="story-title two-lines" lang={s.language}><Name>{s.title}</Name></PageTitle>
        </div>
        <nav className={css.tabs} aria-label="Story">
          <NavLink href={`/stories/${s.id}/details`}>Details</NavLink>
          <NavLink href={`/stories/${s.id}/chapters`}>Chapters</NavLink>
          <NavLink href={`/stories/${s.id}/convert`}>Convert</NavLink>
          <NavLink href={`/stories/${s.id}/publish`}>Publish</NavLink>
        </nav>
      </div>
    </div>
  )
}
