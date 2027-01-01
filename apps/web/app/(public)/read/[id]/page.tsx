import type { Metadata } from 'next'
import Link from 'next/link'
import { publicCoverSrc } from '@/components/shelf'
import { Main } from '@/components/shell'
import { ButtonLink, Cover, cx, Name, plural } from '@/components/ui/basic'
import { PageTitle, When } from '@/components/ui/page'
import { loadPublished } from '@/lib/published'
import css from '@/components/read.module.css'
import ui from '@/components/ui/ui.module.css'

type Props = { params: Promise<{ id: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const s = await loadPublished((await params).id)
  const description = s.description.slice(0, 200) || `A story by ${s.authorName}.`
  return { title: s.title, description, openGraph: { title: s.title, description, type: 'book' } }
}

/** S18: one published story, for anyone. */
export default async function Page({ params }: Props) {
  const s = await loadPublished((await params).id)
  return <>
    <div className={css.band}><div className={css.bandIn}>
      <Cover storyId={s.id} size="large" title={s.title} author={s.authorName} language={s.language} src={publicCoverSrc(s)} />
      <div className={css.bandText}>
        <PageTitle className="story-title" lang={s.language}><Name>{s.title}</Name></PageTitle>
        <p><Name>{s.authorName}</Name></p>
        <p className={css.bandSoft}>{plural(s.chapterCount, 'chapter')}, {plural(s.wordCount, 'word')}. Published <When at={s.publishedAt} />.</p>
      </div>
      <div className={css.bandAction}><ButtonLink look="primary" href={`/read/${s.id}/${s.chapters[0]!.id}`}>Start reading</ButtonLink></div>
    </div></div>
    <Main width="list"><div className="stack">
      {s.description && <p className={css.description} lang={s.language} dir="auto">{s.description}</p>}
      <h2>Chapters</h2>
      <ol className={ui.rows}>{s.chapters.map((c, i) => (
        <li key={c.id} className={ui.row}><span className="soft">{i + 1}</span>
          <div className={ui.rowMain}><Link prefetch={false} href={`/read/${s.id}/${c.id}`} className={cx(ui.rowLink, 'story-item two-lines')} lang={s.language}><Name>{c.title}</Name></Link>
            <span className={ui.detail}>{plural(c.wordCount, 'word')}</span></div></li>))}
      </ol>
      <p className="small"><Link href={`/report?story=${s.id}`}>Report this story</Link></p>
    </div></Main>
  </>
}
