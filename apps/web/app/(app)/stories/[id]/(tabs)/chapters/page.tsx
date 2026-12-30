import { listChapters } from '@app/core/chapters'
import { Chapters } from '@/components/chapters'
import { pageUser } from '@/lib/page'
import { loadStory } from '@/lib/story'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const story = await loadStory((await params).id)
  return <Chapters storyId={story.id} language={story.language} first={await listChapters(await pageUser(), story.id)} />
}
