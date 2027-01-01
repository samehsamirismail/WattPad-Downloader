import 'server-only'
import { randomBytes } from 'node:crypto'
import sharp from 'sharp'
import type { z } from 'zod'
import type { Story, QuickStart, StoryCreate, StoryItem, StoryList, StoryUpdate } from '@app/shared/schemas'
import { newChapterName, UNNAMED, UNTITLED, WORDING } from '@app/shared/limits'
import { conversionStatus } from './conversions.ts'
import { asUser, sql, type Actor, type Tx } from './db.ts'
import { AppError } from './errors.ts'
import { cleanChapter, escapeHtml } from './html.ts'
import { deleteFiles } from './jobs.ts'
import { putFile, streamFile, foldersFor, removeFiles } from './storage.ts'

const PAGE = 50
/** Lets the browser cache a cover until it changes, without showing the storage path. */
export const coverVersion = (path: string | null) => path?.split('/').pop()?.replace('.jpg', '') ?? null

/** Finds the user's own story and locks it, so changes to its chapters happen one at a time. */
export async function lockStory(tx: Tx, id: string) {
  const story = await tx.selectFrom('stories').selectAll().where('id', '=', id).forUpdate().executeTakeFirst()
  if (!story) throw new AppError('NOT_FOUND')
  return story
}

export const listStories = (user: Actor, { q, cursor }: { q: string; cursor?: string | undefined }): Promise<StoryList> =>
  asUser(user, async (tx) => {
    const pattern = `%${q.replace(/[\\%_]/g, '\\$&')}%`
    let query = tx.selectFrom('stories as s')
      .leftJoinLateral(
        (eb) => eb.selectFrom('jobs').select(['status', 'expires_at', 'file_path'])
          .whereRef('story_id', '=', 's.id').where('kind', '=', 'convert').orderBy('created_at', 'desc').limit(1).as('j'),
        (join) => join.onTrue())
      .select((eb) => [
        's.id', 's.title', 's.author_name', 's.language', 's.cover_path', 's.updated_at', 's.blocked_at', 's.published_at',
        sql<string>`s.updated_at::text`.as('sort_key'),
        eb.selectFrom('chapters').select(eb.fn.countAll<number>().as('n')).whereRef('story_id', '=', 's.id').as('chapter_count'),
        'j.status', 'j.expires_at', 'j.file_path',
      ])
      .orderBy('s.updated_at', 'desc').orderBy('s.id', 'desc').limit(PAGE + 1)
    if (q) query = query.where('s.title', 'ilike', pattern)
    const at = cursor && Buffer.from(cursor, 'base64url').toString().match(/^([\d :.+-]+)_([0-9a-f-]{36})$/)
    if (at) query = query.where(sql<boolean>`(s.updated_at, s.id) < (${at[1]}::timestamptz, ${at[2]}::uuid)`)
    const rows = await query.execute()
    const total = await tx.selectFrom('stories').select((eb) => eb.fn.countAll<number>().as('n'))
      .$if(Boolean(q), (x) => x.where('title', 'ilike', pattern)).executeTakeFirstOrThrow()
    const page = rows.slice(0, PAGE)
    const last = page.at(-1)
    return {
      items: page.map((s): StoryItem => ({
        id: s.id, title: s.title, authorName: s.author_name, language: s.language as Story['language'],
        coverVersion: coverVersion(s.cover_path), chapterCount: s.chapter_count ?? 0,
        updatedAt: s.updated_at.toISOString(), blocked: Boolean(s.blocked_at), published: Boolean(s.published_at),
        latestFile: s.status ? conversionStatus({ status: s.status, expires_at: s.expires_at, file_path: s.file_path }) : null,
      })),
      nextCursor: rows.length > PAGE && last ? Buffer.from(`${last.sort_key}_${last.id}`).toString('base64url') : null,
      total: total.n,
    }
  })

/** The chapters that publishing copies. Empty ones are left out, and the rest are numbered again without gaps. */
const draftChapters = (storyId: string) => sql`
  select id, story_id, owner_id, (row_number() over (order by position))::int as position, title, html, word_count, version
  from app.chapters where story_id = ${storyId} and word_count > 0`

async function readStory(tx: Tx, id: string): Promise<Story> {
  const s = await tx.selectFrom('stories as s').selectAll('s').select((eb) => [
    eb.selectFrom('chapters').select(eb.fn.countAll<number>().as('n')).whereRef('story_id', '=', 's.id').as('chapter_count'),
    eb.selectFrom('chapters').select((c) => c.fn.coalesce(c.fn.sum<number>('word_count'), sql<number>`0`).as('n'))
      .whereRef('story_id', '=', 's.id').as('word_count'),
    eb.exists(eb.selectFrom('jobs').select('id').whereRef('story_id', '=', 's.id').where('kind', '=', 'convert')).as('converted'),
    sql<boolean>`exists (
      (select id, position, version from (${draftChapters(id)}) d except select id, position, version from app.published_chapters where story_id = s.id)
      union all
      (select id, position, version from app.published_chapters where story_id = s.id except select id, position, version from (${draftChapters(id)}) d))`.as('changed'),
  ]).where('s.id', '=', id).executeTakeFirst()
  if (!s) throw new AppError('NOT_FOUND')
  return {
    id: s.id, title: s.title, authorName: s.author_name, language: s.language as Story['language'],
    description: s.description, referenceUrl: s.reference_url ?? '', coverVersion: coverVersion(s.cover_path),
    rights: s.rights_choice && s.rights_at
      ? { choice: s.rights_choice as 'author' | 'permission', at: s.rights_at.toISOString() } : null,
    rightsLocked: Boolean((s.converted || s.published_at) && s.rights_choice),
    blockedReason: s.blocked_at ? (s.blocked_reason ?? '') : null,
    publishedAt: s.published_at?.toISOString() ?? null, unpublishedChanges: Boolean(s.published_at && s.changed),
    chapterCount: s.chapter_count ?? 0, wordCount: Number(s.word_count ?? 0), updatedAt: s.updated_at.toISOString(),
  }
}

export const getStory = (user: Actor, id: string) => asUser(user, (tx) => readStory(tx, id))

const rightsNow = (choice: 'author' | 'permission') =>
  ({ rights_choice: choice, rights_version: WORDING.rights.version, rights_at: sql<Date>`now()` })

export const createStory = (user: Actor, body: z.infer<typeof StoryCreate>) => asUser(user, async (tx) => {
  const { id } = await tx.insertInto('stories').values({
    owner_id: user.id, title: body.title, author_name: body.authorName, language: body.language,
    description: body.description, reference_url: body.referenceUrl || null,
    ...(body.rights && rightsNow(body.rights)),
  }).returning('id').executeTakeFirstOrThrow()
  return readStory(tx, id)
})

/**
 * A story with its first chapter, ready for the editor. Without any text, an untitled story that is still empty is
 * opened again, so pressing the button twice does not fill the library.
 */
export const quickStart = (user: Actor, body: z.infer<typeof QuickStart>): Promise<{ storyId: string; chapterId: string }> =>
  asUser(user, async (tx) => {
    const last = await tx.selectFrom('stories').select(['id', 'title', 'language', 'author_name'])
      .orderBy('updated_at', 'desc').limit(1).executeTakeFirst()
    if (!body.title && !body.text && last && Object.values<string>(UNTITLED).includes(last.title)) {
      const chapters = await tx.selectFrom('chapters').select(['id', 'word_count']).where('story_id', '=', last.id).limit(2).execute()
      if (chapters.length === 1 && chapters[0]!.word_count === 0) return { storyId: last.id, chapterId: chapters[0]!.id }
    }
    const language = body.language ?? (last?.language as 'en' | 'ar' | undefined) ?? 'en'
    const profile = await tx.selectFrom('profiles').select('display_name').executeTakeFirst()
    const story = await tx.insertInto('stories').values({
      owner_id: user.id, title: body.title || UNTITLED[language], language,
      author_name: profile?.display_name || last?.author_name || UNNAMED,
    }).returning('id').executeTakeFirstOrThrow()
    const { html, words } = cleanChapter(body.text.split('\n').map((p) => `<p>${escapeHtml(p)}</p>`).join(''))
    const chapter = await tx.insertInto('chapters').values({
      story_id: story.id, owner_id: user.id, position: 1, title: newChapterName(language, 1), html, word_count: words,
    }).returning('id').executeTakeFirstOrThrow()
    return { storyId: story.id, chapterId: chapter.id }
  })

export const updateStory = (user: Actor, id: string, body: z.infer<typeof StoryUpdate>) => asUser(user, async (tx) => {
  await lockStory(tx, id)
  await tx.updateTable('stories').set({
    updated_at: sql`now()`,
    ...(body.title !== undefined && { title: body.title }),
    ...(body.authorName !== undefined && { author_name: body.authorName }),
    ...(body.language !== undefined && { language: body.language }),
    ...(body.description !== undefined && { description: body.description }),
    ...(body.referenceUrl !== undefined && { reference_url: body.referenceUrl || null }),
  }).where('id', '=', id).execute()
  return readStory(tx, id)
})

/** Records who wrote the story. After the first conversion the record stays as it is (FR12, DESIGN 8.1). */
export const setRights = (user: Actor, id: string, choice: 'author' | 'permission') => asUser(user, async (tx) => {
  await lockStory(tx, id)
  const story = await readStory(tx, id)
  if (story.rightsLocked) return story
  await tx.updateTable('stories').set(rightsNow(choice)).where('id', '=', id).execute()
  return readStory(tx, id)
})

export const deleteStory = (user: Actor, id: string) => asUser(user, async (tx) => {
  await lockStory(tx, id)
  await deleteFiles(tx, user.id, { folders: foldersFor(user.id, id) })
  await tx.deleteFrom('stories').where('id', '=', id).execute()
})

// Publishing ---------------------------------------------------------------------

/** Publishes the story, or replaces the copy that readers see with the chapters as they are now. */
export const publishStory = (user: Actor, id: string) => asUser(user, async (tx) => {
  const story = await lockStory(tx, id)
  if (story.blocked_at) throw new AppError('STORY_BLOCKED')
  if (story.rights_choice !== 'author') throw new AppError('RIGHTS_REQUIRED')
  await tx.deleteFrom('published_chapters').where('story_id', '=', id).execute()
  const { rows } = await sql`
    insert into app.published_chapters (id, story_id, owner_id, position, title, html, word_count, version)
    ${draftChapters(id)} returning id`.execute(tx)
  if (!rows.length) throw new AppError('NOTHING_TO_PUBLISH')
  // The first date stays, so publishing small changes does not move a story back to the top of the list.
  await tx.updateTable('stories').set({ published_at: sql`coalesce(published_at, now())` }).where('id', '=', id).execute()
  return readStory(tx, id)
})

export const unpublishStory = (user: Actor, id: string) => asUser(user, async (tx) => {
  await lockStory(tx, id)
  await tx.deleteFrom('published_chapters').where('story_id', '=', id).execute()
  await tx.updateTable('stories').set({ published_at: null }).where('id', '=', id).execute()
  return readStory(tx, id)
})

// Covers -------------------------------------------------------------------------

export async function setCover(user: Actor, id: string, file: Buffer): Promise<Story> {
  await getStory(user, id)
  let image: Buffer
  try {
    const source = sharp(file, { limitInputPixels: 50_000_000, failOn: 'error' })
    const { format } = await source.metadata()
    if (format !== 'jpeg' && format !== 'png') throw new AppError('UNSUPPORTED_TYPE')
    // A new image is made from the pixels, so metadata such as a location is left behind.
    image = await source.rotate().resize(1600, 2400, { fit: 'cover' }).flatten({ background: '#ffffff' })
      .jpeg({ quality: 85 }).toBuffer()
  } catch (e) {
    throw e instanceof AppError ? e : new AppError('UNREADABLE_FILE')
  }
  const path = `covers/${user.id}/${id}/${randomBytes(12).toString('hex')}.jpg`
  await putFile(path, image, 'image/jpeg')
  try {
    return await changeCover(user, id, path)
  } catch (e) {
    await removeFiles([path])
    throw e
  }
}

export const removeCover = (user: Actor, id: string) => changeCover(user, id, null)

const changeCover = (user: Actor, id: string, path: string | null) => asUser(user, async (tx) => {
  const old = await lockStory(tx, id)
  await tx.updateTable('stories').set({ cover_path: path, updated_at: sql`now()` }).where('id', '=', id).execute()
  if (old.cover_path) await deleteFiles(tx, user.id, { paths: [old.cover_path] })
  return readStory(tx, id)
})

export async function openCover(user: Actor, id: string): Promise<ReadableStream> {
  const row = await asUser(user, (tx) =>
    tx.selectFrom('stories').select('cover_path').where('id', '=', id).executeTakeFirst())
  if (!row?.cover_path) throw new AppError('NOT_FOUND')
  return streamFile(row.cover_path)
}
