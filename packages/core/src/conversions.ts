import 'server-only'
import type { Conversion, ConversionRequest, ConversionStatus } from '@app/shared/schemas'
import { hmac, sameText } from './crypto.ts'
import { asUser, sql, type Actor, type Tx } from './db.ts'
import { webEnv } from './env.ts'
import { AppError } from './errors.ts'
import type { Job } from './jobs.ts'
import { checkLimit } from './limits.ts'
import { streamFile } from './storage.ts'
import { lockStory } from './stories.ts'

/** "Expired" is not stored. It is a ready job whose time has passed or whose file is gone. */
export function conversionStatus(job: { status: string; expires_at: Date | null; file_path: string | null }): ConversionStatus {
  if (job.status === 'running') return 'converting'
  if (job.status === 'ready' && (!job.file_path || !job.expires_at || job.expires_at <= new Date())) return 'expired'
  return job.status as 'waiting' | 'ready' | 'failed'
}

type JobRow = Job & { chapter_title: string | null }
const jobRows = (tx: Tx) => tx.selectFrom('jobs as j').leftJoin('chapters as c', 'c.id', 'j.error_chapter_id')
  .selectAll('j').select('c.title as chapter_title').where('j.kind', '=', 'convert')

const toConversion = (j: JobRow): Conversion => ({
  id: j.id, storyId: j.story_id!, options: j.params as ConversionRequest, status: conversionStatus(j),
  errorCode: j.error_code,
  errorChapter: j.error_chapter_id && j.chapter_title ? { id: j.error_chapter_id, title: j.chapter_title } : null,
  fileSize: j.file_size === null ? null : Number(j.file_size),
  createdAt: j.created_at.toISOString(), expiresAt: j.expires_at?.toISOString() ?? null,
})

export const startConversion = (user: Actor, storyId: string, options: ConversionRequest) => asUser(user, async (tx) => {
  // The lock also makes two taps at the same moment wait for each other (FR26).
  const story = await lockStory(tx, storyId)
  if (story.blocked_at) throw new AppError('STORY_BLOCKED')
  if (!story.rights_choice) throw new AppError('RIGHTS_REQUIRED')
  const chapter = await tx.selectFrom('chapters').select('id').where('story_id', '=', storyId).limit(1).executeTakeFirst()
  if (!chapter) throw new AppError('NO_CHAPTERS')

  const params = JSON.stringify(options)
  const active = await jobRows(tx).where('j.story_id', '=', storyId).where('j.status', 'in', ['waiting', 'running'])
    .where(sql<boolean>`j.params = ${params}::jsonb`).executeTakeFirst()
  if (active) return toConversion(active)

  await checkLimit('convertHour', user.id, tx, { limit: 10, window: 'hour' })
  await checkLimit('convertDay', user.id, tx, { limit: 30, window: 'day' })
  const { id } = await tx.insertInto('jobs')
    .values({ kind: 'convert', owner_id: user.id, story_id: storyId, params, max_attempts: 2 })
    .returning('id').executeTakeFirstOrThrow()
  return toConversion(await jobRows(tx).where('j.id', '=', id).executeTakeFirstOrThrow())
})

export const listConversions = (user: Actor, storyId: string) => asUser(user, async (tx) => {
  const story = await tx.selectFrom('stories').select('id').where('id', '=', storyId).executeTakeFirst()
  if (!story) throw new AppError('NOT_FOUND')
  const rows = await jobRows(tx).where('j.story_id', '=', storyId).orderBy('j.created_at', 'desc').limit(50).execute()
  return rows.map(toConversion)
})

export const getConversion = (user: Actor, id: string) => asUser(user, async (tx) => {
  const row = await jobRows(tx).where('j.id', '=', id).executeTakeFirst()
  if (!row) throw new AppError('NOT_FOUND')
  return toConversion(row)
})

// Downloads -----------------------------------------------------------------------

const LINK_MS = 10 * 60_000

/** Finds a file the user may download now. Covers finished conversions and data copies. */
const readyFile = (user: Actor, jobId: string) => asUser(user, async (tx) => {
  const job = await tx.selectFrom('jobs as j').leftJoin('stories as s', 's.id', 'j.story_id')
    .select(['j.id', 'j.kind', 'j.status', 'j.expires_at', 'j.file_path', 's.title', 's.blocked_at'])
    .where('j.id', '=', jobId).where('j.kind', 'in', ['convert', 'export_data']).executeTakeFirst()
  if (!job) throw new AppError('NOT_FOUND')
  if (job.blocked_at) throw new AppError('STORY_BLOCKED')
  const status = conversionStatus(job)
  if (status === 'expired') throw new AppError('FILE_EXPIRED')
  if (status !== 'ready' || !job.file_path) throw new AppError('NOT_FOUND')
  return { path: job.file_path, title: job.title ?? 'my-data' }
})

export async function makeDownloadLink(user: Actor, jobId: string) {
  await readyFile(user, jobId)
  const expires = Date.now() + LINK_MS
  const body = `${jobId}.${expires}`
  return {
    url: `/api/v1/downloads/${body}.${hmac(webEnv().LINK_SIGNING_KEY, `download:${body}`)}`,
    expiresAt: new Date(expires).toISOString(),
  }
}

export async function openDownload(user: Actor, token: string) {
  const [jobId = '', expires = '', signature = ''] = token.split('.')
  if (!sameText(signature, hmac(webEnv().LINK_SIGNING_KEY, `download:${jobId}.${expires}`))) throw new AppError('NOT_FOUND')
  if (Number(expires) < Date.now()) throw new AppError('LINK_EXPIRED')
  const { path, title } = await readyFile(user, jobId)
  const type = path.split('.').pop() as 'epub' | 'pdf' | 'zip'
  return { stream: await streamFile(path), name: `${safeFileName(title)}.${type}`, type }
}

/** The story title without characters that file systems refuse (FR30). */
export function safeFileName(title: string): string {
  const name = title.normalize('NFC')
    .replace(/[\p{Cc}\p{Cf}<>:"/\\|?*]/gu, ' ').replace(/\s+/g, ' ')
    .replace(/^[. ]+|[. ]+$/g, '')
  const short = Array.from(name).slice(0, 100).join('').trim()
  return !short || /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(short) ? 'story' : short
}
