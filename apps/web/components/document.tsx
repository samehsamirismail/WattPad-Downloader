import type { ReactNode } from 'react'
import { Main } from './shell.tsx'
import { Notice } from './ui/basic.tsx'
import { PageTitle } from './ui/page.tsx'

/** S12: plain text with the date and a list of section links at the top. */
export function Document({ title, updated, draft, intro, sections }: {
  title: string; updated: string; draft?: boolean; intro?: ReactNode; sections: [id: string, heading: string, body: ReactNode][]
}) {
  return (
    <Main width="reading"><article className="prose">
      <PageTitle>{title}</PageTitle>
      <p className="soft">Last updated {new Date(updated).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' })}</p>
      {draft && <Notice tone="warning" title="Draft">A lawyer has not reviewed this text yet. It must be reviewed before the service opens to the public.</Notice>}
      {intro}
      <nav aria-label="On this page"><ul>{sections.map(([id, heading]) => <li key={id}><a href={`#${id}`}>{heading}</a></li>)}</ul></nav>
      {sections.map(([id, heading, body]) => <section key={id} className="prose"><h2 id={id}>{heading}</h2>{body}</section>)}
    </article></Main>
  )
}
