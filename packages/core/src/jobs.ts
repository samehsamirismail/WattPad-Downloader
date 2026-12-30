import 'server-only'
import type { Selectable } from 'kysely'
import { db, sql, type Tx } from './db.ts'
import type { Jobs } from './db/types.ts'

export type Job = Selectable<Jobs>
export type JobKind = 'import' | 'convert' | 'export_data' | 'delete_files' | 'delete_account'

export const deleteFiles = (tx: Tx, ownerId: string, target: { folders?: string[]; paths?: string[] }) =>
  tx.insertInto('jobs').values({
    kind: 'delete_files', owner_id: ownerId, max_attempts: 20, params: JSON.stringify(target),
  }).execute()

/** Claims one waiting job, or one whose worker died. Used by the worker only (ARCHITECTURE 5.3). */
export async function claimJob(): Promise<Job | null> {
  const { rows } = await sql<Job>`
    update app.jobs set status = 'running', attempts = attempts + 1, locked_until = now() + interval '5 minutes'
    where id = (
      select id from app.jobs
      where attempts < max_attempts
        and ((status = 'waiting' and run_at <= now()) or (status = 'running' and locked_until < now()))
      order by run_at for update skip locked limit 1)
    returning *`.execute(db())
  return rows[0] ?? null
}

/** Each of these touches the job only while this attempt still owns it. */
const mine = (job: Job) => db().updateTable('jobs').where('id', '=', job.id)
  .where('attempts', '=', job.attempts).where('status', '=', 'running')

export const renewClaim = (job: Job) => mine(job).set({ locked_until: sql`now() + interval '5 minutes'` }).execute()

export async function finishJob(job: Job, file?: { path: string; size: number; days: number }): Promise<boolean> {
  const row = await mine(job).set({
    status: 'ready', finished_at: sql`now()`, locked_until: null, error_code: null, error_chapter_id: null,
    ...(file && { file_path: file.path, file_size: file.size, expires_at: sql<Date>`now() + ${file.days} * interval '1 day'` }),
  }).returning('id').executeTakeFirst()
  return Boolean(row)
}

/** Puts a job back in the queue, or marks it failed when it may not run again. */
export async function failJob(job: Job, code: string, options: { retry: boolean; chapterId?: string }): Promise<'waiting' | 'failed'> {
  const again = options.retry && job.attempts < job.max_attempts
  // 10 seconds at first, then longer, up to 12 hours for jobs that may try 20 times.
  const seconds = Math.min(10 * 2 ** (job.attempts - 1), 43_200)
  await mine(job).set(again
    ? { status: 'waiting', locked_until: null, run_at: sql`now() + ${seconds} * interval '1 second'` }
    : { status: 'failed', locked_until: null, finished_at: sql`now()`, error_code: code, error_chapter_id: options.chapterId ?? null },
  ).execute()
  return again ? 'waiting' : 'failed'
}

export const releaseJob = (job: Job) =>
  mine(job).set({ status: 'waiting', locked_until: null, attempts: job.attempts - 1 }).execute()
