import { DetailsForm } from '@/components/details-form'
import { loadStory } from '@/lib/story'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const story = await loadStory((await params).id)
  return <DetailsForm story={story} />
}
