import 'server-only'
import type { Language } from '@app/shared/schemas'
import { db } from './db.ts'
import { AppError } from './errors.ts'
import { streamFile } from './storage.ts'
import { coverVersion } from './stories.ts'

/** Everything here is public. It reads only the two public views, which decide what a visitor may see. */
export interface PublicStory {
  id: string; title: string; authorName: string; language: Language; description: string
  coverVersion: string | null; publishedAt: string; chapterCount: number; wordCount: number
}

const stories = () => db().selectFrom('public_stories as s').selectAll('s').select((eb) => [
  eb.selectFrom('public_chapters').select(eb.fn.countAll<number>().as('n')).whereRef('story_id', '=', 's.id').as('chapter_count'),
  eb.selectFrom('public_chapters').select((c) => c.fn.sum<number>('word_count').as('n')).whereRef('story_id', '=', 's.id').as('word_count'),
])
type Row = Awaited<ReturnType<ReturnType<typeof stories>['execute']>>[number]
// Kysely cannot know that the columns of a view are never null.
const toStory = (s: Row): PublicStory => ({
  id: s.id!, title: s.title!, authorName: s.author_name!, language: s.language as Language, description: s.description!,
  coverVersion: coverVersion(s.cover_path), publishedAt: s.published_at!.toISOString(),
  chapterCount: s.chapter_count ?? 0, wordCount: Number(s.word_count ?? 0),
})

/** Newest first. shortcut: pages by offset, which slows down after some thousands of stories. Then use a cursor. */
export async function listPublished(page: number, size: number): Promise<{ items: PublicStory[]; more: boolean }> {
  const rows = await stories().orderBy('s.published_at', 'desc').orderBy('s.id', 'desc')
    .limit(size + 1).offset((page - 1) * size).execute()
  return { items: rows.slice(0, size).map(toStory), more: rows.length > size }
}

export async function getPublished(id: string) {
  const story = await stories().where('s.id', '=', id).executeTakeFirst()
  if (!story) throw new AppError('NOT_FOUND')
  const chapters = await db().selectFrom('public_chapters').select(['id', 'title', 'word_count'])
    .where('story_id', '=', id).orderBy('position').execute()
  return { ...toStory(story), chapters: chapters.map((c) => ({ id: c.id!, title: c.title!, wordCount: c.word_count! })) }
}

export async function getPublishedChapter(storyId: string, id: string): Promise<{ id: string; title: string; html: string }> {
  const c = await db().selectFrom('public_chapters').select(['id', 'title', 'html'])
    .where('story_id', '=', storyId).where('id', '=', id).executeTakeFirst()
  if (!c) throw new AppError('NOT_FOUND')
  return { id: c.id!, title: c.title!, html: c.html! }
}

export async function openPublishedCover(id: string): Promise<ReadableStream> {
  const row = await db().selectFrom('public_stories').select('cover_path').where('id', '=', id).executeTakeFirst()
  if (!row?.cover_path) throw new AppError('NOT_FOUND')
  return streamFile(row.cover_path)
}
