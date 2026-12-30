import type { Metadata } from 'next'
import { getChapter, listChapters } from '@app/core/chapters'
import { notFound } from 'next/navigation'
import { ChapterEditor } from '@/components/chapter-editor'
import { orNotFound, pageUser } from '@/lib/page'
import { loadStory } from '@/lib/story'

export const metadata: Metadata = { title: 'Edit chapter' }

export default async function Page({ params }: { params: Promise<{ id: string; chapterId: string }> }) {
  const { id, chapterId } = await params
  const user = await pageUser()
  const story = await loadStory(id)
  const chapter = await orNotFound(chapterId, (x) => getChapter(user, x))
  if (chapter.storyId !== story.id) notFound()
  return <ChapterEditor key={chapter.id} chapterId={chapter.id} storyId={story.id} userId={user.id} language={story.language}
    chapters={await listChapters(user, story.id)} />
}
