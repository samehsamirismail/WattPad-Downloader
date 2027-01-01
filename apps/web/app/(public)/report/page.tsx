import type { Metadata } from 'next'
import { webEnv } from '@app/core/env'
import { ReportForm } from '@/components/report-form'
import { Main } from '@/components/shell'
import { loadPublished } from '@/lib/published'

export const metadata: Metadata = { title: 'Report misuse' }
export default async function Page({ searchParams }: { searchParams: Promise<{ story?: string }> }) {
  const { story: id } = await searchParams
  const story = id ? await loadPublished(id) : null
  const about = story ? `Story: ${story.title}\nAddress: ${webEnv().APP_ORIGIN}/read/${story.id}\n\n` : ''
  return <Main width="form"><ReportForm about={about} /></Main>
}
