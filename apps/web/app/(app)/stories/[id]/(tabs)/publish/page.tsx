import { webEnv } from '@app/core/env'
import { Publish } from '@/components/publish'
import { loadStory } from '@/lib/story'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const story = await loadStory((await params).id)
  return <Publish story={story} address={`${webEnv().APP_ORIGIN}/read/${story.id}`} />
}
