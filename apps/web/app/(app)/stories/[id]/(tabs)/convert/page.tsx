import { listConversions } from '@app/core/conversions'
import { Convert } from '@/components/convert'
import { pageUser } from '@/lib/page'
import { loadStory } from '@/lib/story'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const story = await loadStory((await params).id)
  return <Convert story={story} first={await listConversions(await pageUser(), story.id)} />
}
