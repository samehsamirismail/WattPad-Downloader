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

/** S1. The first thing on the page is an open book to write in. */
export default async function Page() {
  const user = await maybeUser()
  const { items } = await listPublished(1, 3)
  const bring = user ? '/stories/new' : '/sign-up?next=/stories/new'
  return <>
    <div className={css.band}><div className={css.hero}>
      <div className={css.intro}>
        <PageTitle className={css.headline}>Write a story, publish it, download it {'as\u00a0a\u00a0book'}</PageTitle>
        <div className={css.lead}>
          <p>Start in the open book. Your first lines become chapter one.</p>
          <p>Is your story already on Wattpad? <Link href={bring}>Bring it in</Link></p>
        </div>
      </div>
      <FirstPage signedIn={Boolean(user)} />
    </div></div>

    <Main width="wide"><div className={css.sections}>
      {items.length > 0 && <section className="stack-wide">
        <div className="bar between"><h2 className={css.head}>New stories to read</h2><ButtonLink href="/read">See all stories</ButtonLink></div>
        <Shelf stories={items} />
      </section>}

      {/* The pictures are made from the app's own parts, with sample stories written for it. */}
      <section aria-label="What you can do" className={css.uses}>
        <div className={`${css.use} ${css.first}`}>
          <div className={css.say}><h2 className={css.head}>Write when the idea comes</h2>
            <p>One press opens an empty page. Your words save as you type, and stay on your phone or computer if the connection drops.</p></div>
          <div className={css.paper} aria-hidden>
            <div className={css.paperTop}><span className="story-title">The last boat</span><Status is="saved" /></div>
            <div className="story-body"><p>The last boat left at four, and nobody waved.</p>
              <p>Mara counted the steps up to the lamp room, as she did every evening. There were always two hundred and twelve. Tonight she counted two hundred and thirteen.</p>
              <div className={css.more}><p>She went back down and counted again. Two hundred and twelve. The extra step had gone, and it had left a wet footprint on the landing.</p><hr />
                <p>By morning the footprint was dry. Mara drew around it with chalk and went to look for the logbook.</p></div></div>
          </div>
        </div>
        <div className={css.use}>
          <div className={css.say}><h3>Publish when it&apos;s ready</h3>
            <p>Anyone can read your story without an account. Later edits stay private until you publish them, and you can take it down at any time.</p></div>
          <div className={css.pair} aria-hidden>
            <Cover storyId="0001" size="large" title="The Lighthouse Keeper" author="Nora Hale" language="en" />
            <Cover storyId="0003" size="large" title="حارسة البحر" author="سلمى نور" language="ar" />
            <Cover storyId="0002" size="large" title="Paper Boats" author="Nora Hale" language="en" />
          </div>
        </div>
        <div className={css.use}>
          <div className={css.say}><h3>Download it as a book</h3>
            <p>Choose EPUB for phones and e-readers, or PDF for printing. Both get a cover and a table of contents. Arabic books open from the right.</p></div>
          <ul className={`${ui.rows} ${css.files}`} aria-hidden>
            <li><strong>EPUB</strong><Status is="ready" /></li>
            <li><strong>PDF, A5, medium text</strong><Status is="ready" /></li>
            <li><strong>PDF, A4, large text</strong><Status is="converting" /></li>
          </ul>
        </div>
      </section>

      <section className={css.bring}>
        <div className="stack">
          <h2 className={css.head}>Turn your Wattpad story into a book file</h2>
          <div><ButtonLink look="primary" href={bring}>Bring in a story</ButtonLink></div>
        </div>
        <div className="stack">
          <ol className={css.steps}>
            <li><h3>Get your text</h3><p>Copy the chapters of your own story, or find the document you wrote them in.</p></li>
            <li><h3>Add it here</h3><p>Paste one chapter at a time, or upload a DOCX, TXT or HTML file and check how we split it.</p></li>
            <li><h3>Download the book</h3><p>Convert it to EPUB or PDF. You can also publish it here if you wrote it.</p></li>
          </ol>
          <p className="small soft">We can&apos;t fetch a story from a Wattpad link, because Wattpad doesn&apos;t allow it. Use stories you wrote, or stories whose author gave you permission. If someone is using your work here, <Link href="/report">report it</Link>.</p>
        </div>
      </section>
    </div></Main>
  </>
}
