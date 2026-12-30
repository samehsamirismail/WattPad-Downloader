import { redirect } from 'next/navigation'
import { loadStory } from '@/lib/story'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  redirect(`/stories/${(await loadStory((await params).id)).id}/chapters`)
}
