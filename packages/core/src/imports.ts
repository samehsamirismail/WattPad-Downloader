import 'server-only'
import { randomUUID } from 'node:crypto'
import type { z } from 'zod'
import { ImportProposal, type ImportConfirm, type ImportView } from '@app/shared/schemas'
import { MAX_UPLOAD_BYTES } from '@app/shared/limits'
import { addChapters } from './chapters.ts'
import { asUser, type Actor } from './db.ts'
import { AppError } from './errors.ts'
import { cleanChapter, fromBlocks, type Block } from './html.ts'
import { deleteFiles } from './jobs.ts'
import { checkLimit } from './limits.ts'
import { getFile, putFile, removeFiles } from './storage.ts'
import { getStory } from './stories.ts'

export type SourceType = 'docx' | 'txt' | 'html'
/** What the worker stores beside the source file once it has read it. */
export interface StoredProposal extends Omit<ImportProposal, 'blocks'> { blocks: (Pick<Block, 'tag' | 'html'> & { words: number })[] }

const TYPES: Record<string, SourceType> = { docx: 'docx', txt: 'txt', html: 'html', htm: 'html' }

/** Checks the real content against the extension (SEC6). */
export function detectType(name: string, bytes: Uint8Array): SourceType {
  const type = TYPES[name.split('.').pop()?.toLowerCase() ?? '']
  if (!type) throw new AppError('UNSUPPORTED_TYPE')
  const starts = (...b: number[]) => b.every((x, i) => bytes[i] === x)
  if (type === 'docx') {
    if (!starts(0x50, 0x4b, 0x03, 0x04)) throw new AppError('UNSUPPORTED_TYPE')
    return type
  }
  const utf16 = starts(0xff, 0xfe) || starts(0xfe, 0xff)
  const known = starts(0x50, 0x4b) || starts(0x25, 0x50, 0x44, 0x46) || starts(0xd0, 0xcf, 0x11, 0xe0) || starts(0x7b, 0x5c, 0x72, 0x74)
  if (known || (!utf16 && bytes.subarray(0, 8192).includes(0))) throw new AppError('UNSUPPORTED_TYPE')
  return type
}

export const proposalPath = (sourcePath: string) => `${sourcePath}.json`

export async function startImport(user: Actor, storyId: string, name: string, bytes: Buffer): Promise<ImportView> {
  const story = await getStory(user, storyId)
  if (bytes.length > MAX_UPLOAD_BYTES) throw new AppError('FILE_TOO_LARGE')
  if (bytes.length === 0) throw new AppError('NO_TEXT_FOUND')
  const type = detectType(name, bytes)
  await checkLimit('upload', user.id)
  const id = randomUUID()
  const path = `sources/${user.id}/${storyId}/${id}`
  await putFile(path, bytes, 'application/octet-stream')
  try {
    await asUser(user, (tx) => tx.insertInto('jobs').values({
      id, kind: 'import', owner_id: user.id, story_id: storyId, max_attempts: 2,
      params: JSON.stringify({ path, type, language: story.language }),
    }).execute())
  } catch (e) {
    await removeFiles([path])
    throw e
  }
  return { id, status: 'waiting', errorCode: null, proposal: null }
}

const readJob = (user: Actor, id: string) => asUser(user, async (tx) => {
  const job = await tx.selectFrom('jobs').select(['id', 'status', 'params', 'error_code', 'story_id'])
    .where('id', '=', id).where('kind', '=', 'import').executeTakeFirst()
  if (!job) throw new AppError('NOT_FOUND')
  return { ...job, path: (job.params as { path: string }).path }
})

const readProposal = async (path: string) => JSON.parse((await getFile(proposalPath(path))).toString()) as StoredProposal

export async function getImport(user: Actor, id: string): Promise<ImportView> {
  const job = await readJob(user, id)
  const view = { id, status: job.status as ImportView['status'], errorCode: job.error_code }
  if (job.status !== 'ready') return { ...view, proposal: null }
  const { blocks, ...rest } = await readProposal(job.path)
  return {
    ...view,
    proposal: ImportProposal.parse({
      ...rest,
      blocks: blocks.map((b) => ({
        // Text only, so the browser never shows markup from the file.
        text: b.tag === 'hr' ? '* * *' : preview(b.html), words: b.words, heading: b.tag === 'h2',
      })),
    }),
  }
}

const preview = (html: string) => {
  const text = html.slice(0, 1000).replace(/<[^>]*(>|$)/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
  const letters = Array.from(text)
  return letters.length > 160 ? `${letters.slice(0, 160).join('')}…` : text
}

/** Creates the chapters the user confirmed. The text comes from our stored copy, not from the request. */
export async function confirmImport(user: Actor, id: string, body: z.infer<typeof ImportConfirm>): Promise<{ added: number }> {
  const job = await readJob(user, id)
  if (job.status !== 'ready') throw new AppError('INVALID_INPUT')
  const { blocks } = await readProposal(job.path)
  const used = new Set<number>()
  const chapters = body.chapters.map((c) => {
    const picked = c.parts.flatMap(({ from, to }) => {
      if (to >= blocks.length || from > to + 1) throw new AppError('INVALID_INPUT')
      return blocks.slice(from, to + 1).map((b, i) => {
        if (used.has(from + i)) throw new AppError('INVALID_INPUT')
        used.add(from + i)
        return b
      })
    })
    const { html, words } = cleanChapter(fromBlocks(picked))
    return { title: c.title, html, words }
  })
  await asUser(user, async (tx) => {
    // Deleting the job first means a second confirmation finds nothing and adds nothing.
    const gone = await tx.deleteFrom('jobs').where('id', '=', id).returning('id').executeTakeFirst()
    if (!gone) throw new AppError('NOT_FOUND')
    await addChapters(tx, user, job.story_id!, chapters)
    await deleteFiles(tx, user.id, { paths: [job.path, proposalPath(job.path)] })
  })
  return { added: chapters.length }
}

export async function cancelImport(user: Actor, id: string): Promise<void> {
  const job = await readJob(user, id)
  await asUser(user, async (tx) => {
    await tx.deleteFrom('jobs').where('id', '=', id).execute()
    await deleteFiles(tx, user.id, { paths: [job.path, proposalPath(job.path)] })
  })
}
