import type { Metadata } from 'next'
import { ChevronLeft } from 'lucide-react'
import Link from 'next/link'
import { getPublishedChapter } from '@app/core/published'
import { Main } from '@/components/shell'
import { ButtonLink, cx, Name } from '@/components/ui/basic'
import { PageTitle } from '@/components/ui/page'
import { orNotFound } from '@/lib/page'
import { loadPublished } from '@/lib/published'
import css from '@/components/read.module.css'
import story from '@/components/story.module.css'

type Props = { params: Promise<{ id: string; chapterId: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id, chapterId } = await params
  const s = await loadPublished(id)
  const chapter = s.chapters.find((c) => c.id === chapterId)
  return { title: chapter ? `${chapter.title}, ${s.title}` : s.title }
}

export default async function Page({ params }: Props) {
  const { id, chapterId } = await params
  const s = await loadPublished(id)
  const chapter = await orNotFound(chapterId, (x) => getPublishedChapter(s.id, x))
  const at = s.chapters.findIndex((c) => c.id === chapter.id)
  const before = s.chapters[at - 1], after = s.chapters[at + 1]
  const rtl = s.language === 'ar'
  return (
    <Main width="reading"><article className={css.chapter}>
      <div className={css.chapterTop}><Link className={story.backLink} href={`/read/${s.id}`}><ChevronLeft size={20} strokeWidth={1.75} aria-hidden /><Name>{s.title}</Name></Link></div>
      <PageTitle className={css.chapterTitle!} lang={s.language}><Name>{chapter.title}</Name></PageTitle>
      {/* Chapters hold only the few tags the server lets through when it saves them (SEC7). */}
      <div className={cx('story-body', css.text)} lang={s.language} dir={rtl ? 'rtl' : 'ltr'} dangerouslySetInnerHTML={{ __html: chapter.html }} />
      <nav className={css.turn} aria-label="Chapters">
        {before ? <ButtonLink href={`/read/${s.id}/${before.id}`}>Previous chapter</ButtonLink> : <span />}
        {after ? <ButtonLink look="primary" href={`/read/${s.id}/${after.id}`}>Next chapter</ButtonLink>
          : <ButtonLink href={`/read/${s.id}`}>Back to the story</ButtonLink>}
      </nav>
    </article></Main>
  )
}
