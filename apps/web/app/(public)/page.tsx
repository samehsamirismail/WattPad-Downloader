import type { Metadata } from 'next'
import Link from 'next/link'
import { PRODUCT_NAME } from '@app/shared/limits'
import { listPublished } from '@app/core/published'
import { Shelf } from '@/components/shelf'
import { Main } from '@/components/shell'
import { ButtonLink, Cover, Status } from '@/components/ui/basic'
import { PageTitle } from '@/components/ui/page'
import { FirstPage } from '@/components/write'
import { maybeUser } from '@/lib/page'
import ui from '@/components/ui/ui.module.css'
import css from './landing.module.css'

export const metadata: Metadata = { title: { absolute: `${PRODUCT_NAME}: write, publish and download stories` } }

/** S1. The first thing on the page is a real page to write on. */
export default async function Page() {
  const user = await maybeUser()
  const { items } = await listPublished(1, 3)
  const bring = user ? '/stories/new' : '/sign-up?next=/stories/new'
  return <>
    <div className={css.band}><div className={css.hero}>
      <div className={css.intro}>
        <PageTitle className={css.headline}>Write a story, publish it, download it as a book</PageTitle>
        <p className={css.lead}>Start on this page. {PRODUCT_NAME} saves your chapters, puts them online when you say so, and turns them into EPUB and PDF files.</p>
        <p>Is your story already on Wattpad? <Link href={bring}>Bring it in</Link></p>
      </div>
      <div className={css.start}><FirstPage signedIn={Boolean(user)} /></div>
    </div></div>

    <Main width="wide"><div className={css.sections}>
      {/* The pictures are made from the app's own parts, with sample stories written for it. */}
      <section aria-label="What you can do" className={css.uses}>
        <div className={css.use}>
          <div className="stack-tight"><h2>Write when the idea comes</h2>
            <p>One press opens an empty page. Your words save as you type, and stay on your phone or computer if the connection drops.</p></div>
          <div className={css.picture} aria-hidden>
            <div className={css.paper}><div className={css.paperTop}><span className="story-item">The last boat</span><Status is="saved" /></div>
              <p className="story-body">The last boat left at four, and nobody waved.</p></div>
          </div>
        </div>
        <div className={css.use}>
          <div className="stack-tight"><h2>Publish when it&apos;s ready</h2>
            <p>People can read your story without an account. You keep editing in private, and they see the new text when you publish it. You can take a story down at any time.</p></div>
          <div className={css.picture} aria-hidden>
            <div className={css.pair}>
              <Cover size="medium" title="The Lighthouse Keeper" author="Nora Hale" language="en" />
              <div className={css.pairText}><span className="story-item">The Lighthouse Keeper</span><span className="small">Nora Hale</span>
                <span className="small soft">Published</span></div>
              <Cover size="medium" title="حارسة البحر" author="سلمى نور" language="ar" />
              <div className={css.pairText}><span className="story-item" lang="ar">حارسة البحر</span><span className="small">سلمى نور</span>
                <span className="small soft">Published</span></div>
            </div>
          </div>
        </div>
        <div className={css.use}>
          <div className="stack-tight"><h2>Download it as a book</h2>
            <p>Choose EPUB for phones and e-readers, or PDF for printing. Both get a cover and a table of contents. Arabic books open from the right.</p></div>
          <div className={css.picture} aria-hidden>
            <ul className={`${ui.rows} ${css.paper}`}>
              <li className={css.file}><strong>EPUB</strong><Status is="ready" /></li>
              <li className={css.file}><strong>PDF, A5, medium text</strong><Status is="ready" /></li>
            </ul>
          </div>
        </div>
      </section>

      <section className="stack">
        <h2>Turn your Wattpad story into a book file</h2>
        <ol className={css.steps}>
          <li><h3>Get your text</h3><p>Copy the chapters of your own story, or find the document you wrote them in.</p></li>
          <li><h3>Add it here</h3><p>Paste one chapter at a time, or upload a DOCX, TXT or HTML file and check how we split it.</p></li>
          <li><h3>Download the book</h3><p>Convert it to EPUB or PDF. You can also publish it here if you wrote it.</p></li>
        </ol>
        <div><ButtonLink href={bring}>Bring in a story</ButtonLink></div>
        <p className={css.note}>We can&apos;t fetch a story from a Wattpad link, because Wattpad doesn&apos;t allow it. Use stories you wrote, or stories whose author gave you permission. If someone is using your work here, <Link href="/report">report it</Link>.</p>
      </section>

      {items.length > 0 && <section className="stack">
        <div className="bar between"><h2>New stories to read</h2><Link href="/read">See all stories</Link></div>
        <Shelf stories={items} />
      </section>}
    </div></Main>
  </>
}
