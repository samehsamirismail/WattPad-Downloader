import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { Main } from '@/components/shell'
import { StoryBand } from '@/components/story-band'
import { Notice } from '@/components/ui/basic'
import { contactAddress } from '@/lib/contact'
import { loadStory } from '@/lib/story'

type Props = { params: Promise<{ id: string }>; children: ReactNode }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: (await loadStory((await params).id)).title }
}

export default async function StoryLayout({ params, children }: Props) {
  const story = await loadStory((await params).id)
  return <>
    <StoryBand story={story} />
    <Main width="list"><div className="stack">
      {story.blockedReason !== null && (
        <Notice tone="danger" title="This story is blocked">
          {story.blockedReason} It can&apos;t be converted or downloaded. Questions? Write to <a href={`mailto:${contactAddress()}`}>{contactAddress()}</a>.
        </Notice>
      )}
      {children}
    </div></Main>
  </>
}
