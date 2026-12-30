import 'server-only'
import type { z } from 'zod'
import type { Chapter, ChapterItem, ChapterUpdate } from '@app/shared/schemas'
import { MAX_CHAPTERS, MAX_WORDS } from '@app/shared/limits'
import { asUser, sql, type Actor, type Tx } from './db.ts'
import { AppError } from './errors.ts'
import { cleanChapter } from './html.ts'
import { lockStory } from './stories.ts'

interface Row { id: string; position: number; title: string; word_count: number; version: number; updated_at: Date }
const toItem = (c: Row): ChapterItem => ({
  id: c.id, position: c.position, title: c.title, wordCount: c.word_count, version: c.version,
  updatedAt: c.updated_at.toISOString(),
})

const touch = (tx: Tx, storyId: string) =>
  tx.updateTable('stories').set({ updated_at: sql`now()` }).where('id', '=', storyId).execute()

const listRows = (tx: Tx, storyId: string) => tx.selectFrom('chapters')
  .select(['id', 'position', 'title', 'word_count', 'version', 'updated_at'])
  .where('story_id', '=', storyId).orderBy('position').execute()

export const listChapters = (user: Actor, storyId: string) => asUser(user, async (tx) => {
  const story = await tx.selectFrom('stories').select('id').where('id', '=', storyId).executeTakeFirst()
  if (!story) throw new AppError('NOT_FOUND')
  return (await listRows(tx, storyId)).map(toItem)
})

/** Adds chapters at the end, within the limits in FR20. The caller has already cleaned the text. */
export async function addChapters(
  tx: Tx, user: Actor, storyId: string, chapters: { title: string; html: string; words: number }[],
): Promise<string[]> {
  await lockStory(tx, storyId)
  const now = await tx.selectFrom('chapters').where('story_id', '=', storyId).select((eb) => [
    eb.fn.countAll<number>().as('n'), eb.fn.max('position').as('last'),
    eb.fn.coalesce(eb.fn.sum<number>('word_count'), sql<number>`0`).as('words'),
  ]).executeTakeFirstOrThrow()
  if (now.n + chapters.length > MAX_CHAPTERS) throw new AppError('CHAPTER_LIMIT_REACHED')
  if (Number(now.words) + chapters.reduce((sum, c) => sum + c.words, 0) > MAX_WORDS) throw new AppError('WORD_LIMIT_REACHED')
  const rows = await tx.insertInto('chapters').values(chapters.map((c, i) => ({
    story_id: storyId, owner_id: user.id, position: (now.last ?? 0) + 1 + i, title: c.title, html: c.html, word_count: c.words,
  }))).returning('id').execute()
  await touch(tx, storyId)
  return rows.map((r) => r.id)
}

export async function createChapter(user: Actor, storyId: string, title: string, dirty: string): Promise<Chapter> {
  const { html, words, removedImages } = cleanChapter(dirty)
  return asUser(user, async (tx) => {
    const [id] = await addChapters(tx, user, storyId, [{ title, html, words }])
    return { ...(await readChapter(tx, id!)), removedImages }
  })
}

async function readChapter(tx: Tx, id: string): Promise<Chapter> {
  const c = await tx.selectFrom('chapters').selectAll().where('id', '=', id).executeTakeFirst()
  if (!c) throw new AppError('NOT_FOUND')
  return { ...toItem(c), storyId: c.story_id, html: c.html, removedImages: 0 }
}

export const getChapter = (user: Actor, id: string) => asUser(user, (tx) => readChapter(tx, id))

export async function updateChapter(user: Actor, id: string, body: z.infer<typeof ChapterUpdate>): Promise<Chapter> {
  const clean = body.html === undefined ? null : cleanChapter(body.html)
  return asUser(user, async (tx) => {
    const before = await readChapter(tx, id)
    if (clean && clean.words > before.wordCount) {
      await lockStory(tx, before.storyId)
      const others = await tx.selectFrom('chapters').where('story_id', '=', before.storyId).where('id', '!=', id)
        .select((eb) => eb.fn.coalesce(eb.fn.sum<number>('word_count'), sql<number>`0`).as('words')).executeTakeFirstOrThrow()
      if (Number(others.words) + clean.words > MAX_WORDS) throw new AppError('WORD_LIMIT_REACHED')
    }
    const saved = await tx.updateTable('chapters').set({
      version: sql`version + 1`, updated_at: sql`now()`,
      ...(clean && { html: clean.html, word_count: clean.words }),
      ...(body.title !== undefined && { title: body.title }),
    }).where('id', '=', id).where('version', '=', body.version).returning('id').executeTakeFirst()
    // Another device saved first. Send its text back, so both can be shown (FR17).
    if (!saved) throw new AppError('CHAPTER_CONFLICT', { details: await readChapter(tx, id) })
    await touch(tx, before.storyId)
    return { ...(await readChapter(tx, id)), removedImages: clean?.removedImages ?? 0 }
  })
}

const renumber = (tx: Tx, ids: string[]) => sql`
  update app.chapters c set position = n.position
  from unnest(${ids}::uuid[]) with ordinality as n (id, position)
  where c.id = n.id and c.position <> n.position`.execute(tx)

export const reorderChapters = (user: Actor, storyId: string, ids: string[]) => asUser(user, async (tx) => {
  await lockStory(tx, storyId)
  const stored = await listRows(tx, storyId)
  const wanted = new Set(ids)
  // A chapter was added or removed elsewhere. The client reloads the list and shows the current order.
  if (ids.length !== stored.length || wanted.size !== ids.length || stored.some((c) => !wanted.has(c.id))) {
    throw new AppError('INVALID_INPUT')
  }
  await renumber(tx, ids)
  await touch(tx, storyId)
  return (await listRows(tx, storyId)).map(toItem)
})

export const deleteChapter = (user: Actor, id: string) => asUser(user, async (tx) => {
  const { storyId } = await readChapter(tx, id)
  await lockStory(tx, storyId)
  await tx.deleteFrom('chapters').where('id', '=', id).execute()
  await renumber(tx, (await listRows(tx, storyId)).map((c) => c.id))
  await touch(tx, storyId)
})
