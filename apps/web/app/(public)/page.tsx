import type { Metadata } from 'next'
import Link from 'next/link'
import { PRODUCT_NAME } from '@app/shared/limits'
import { Main } from '@/components/shell'
import { ButtonLink, Cover, plural } from '@/components/ui/basic'
import { PageTitle } from '@/components/ui/page'
import { maybeUser } from '@/lib/page'
import ui from '@/components/ui/ui.module.css'
import css from './landing.module.css'

export const metadata: Metadata = { title: { absolute: `${PRODUCT_NAME}: turn your chapters into EPUB or PDF` } }

// Sample stories written for this product.
const EN = { title: 'The Lighthouse Keeper', author: 'Nora Hale', chapters: [['The last boat', 2140], ['Salt on the stairs', 1876], ['A light in fog', 2302], ['What the storm left', 1954]] as [string, number][] }
const EN_PAGE = ['The last boat left at four, and nobody waved.', 'Mara counted the steps up to the lamp room, as she did every evening. There were always two hundred and twelve. Tonight she counted two hundred and thirteen.']
const AR = { title: 'حارسة البحر', author: 'سلمى نور' }
const AR_PAGE = ['غادر آخر قارب عند الرابعة، ولم يلوّح أحد.', 'عدّت مرام درجات البرج كما تفعل كل مساء. كانت دائمًا مئتين واثنتي عشرة درجة، لكنها عدّت الليلة درجة إضافية.']

export default async function Page() {
  const user = await maybeUser()
  const cta = user ? <ButtonLink look="primary" href="/library">Go to your library</ButtonLink> : <ButtonLink look="primary" href="/sign-up">Create account</ButtonLink>
  return (
    <Main width="wide"><div className={css.sections}>
      <section className={css.hero}>
        <div className="stack">
          <PageTitle>Turn your chapters into a book file</PageTitle>
          <p className={css.lead}>Add your chapters once and get a clean EPUB or PDF, with a cover and table of contents, on your phone or computer.</p>
          <div>{cta}</div>
          <p className="soft">For stories you wrote or have permission to use.</p>
        </div>
        <div className={css.product}>
          <ol className={ui.rows} aria-label="Example chapter list">{EN.chapters.map(([name, words], i) => (
            <li key={name} className={ui.row}><span className="soft">{i + 1}</span>
              <div className={ui.rowMain}><span className="story-item">{name}</span><span className={ui.detail}>{plural(words, 'word')}</span></div></li>))}
          </ol>
          <Cover size="large" title={EN.title} author={EN.author} language="en" />
        </div>
      </section>

      <section className="stack">
        <h2>Books that open the right way, in English and in Arabic</h2>
        <div className={css.pair}>
          <Sample {...EN} language="en" heading="The last boat" text={EN_PAGE} />
          <Sample {...AR} language="ar" heading="آخر قارب" text={AR_PAGE} />
        </div>
      </section>

      <section className="stack">
        <h2>How it works</h2>
        <ol className={css.steps}>
          <li><h3>Add your chapters</h3><p>Paste the text, or upload a DOCX, TXT or HTML file with several chapters.</p></li>
          <li><h3>Check the order and the cover</h3><p>Move and rename chapters, and add a cover image if you have one.</p></li>
          <li><h3>Download the file</h3><p>Choose EPUB for reading apps, or PDF for printing.</p></li>
        </ol>
      </section>

      <section className="prose">
        <h2>What you can convert</h2>
        <p>Use stories you wrote, or stories whose author gave you permission. We ask you to confirm this before the first conversion.</p>
        <p>{PRODUCT_NAME} can&apos;t fetch a story from a Wattpad link. You add the text yourself.</p>
        <p>Is someone using your work here without permission? <Link href="/report">Report misuse</Link>.</p>
      </section>
    </div></Main>
  )
}

function Sample({ title, author, language, heading, text }: { title: string; author: string; language: 'en' | 'ar'; heading: string; text: string[] }) {
  return (
    <figure className={css.sample} dir={language === 'ar' ? 'rtl' : 'ltr'}>
      <Cover size="medium" title={title} author={author} language={language} />
      <div className={`story-body ${css.sheet}`} lang={language}><p className={css.heading}>{heading}</p>{text.map((t) => <p key={t}>{t}</p>)}</div>
    </figure>
  )
}
