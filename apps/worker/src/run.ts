import { claimJob, failJob, renewClaim, type Job, type JobKind } from '@app/core/jobs'
import { describeError, log } from '@app/core/log'
import { StorageError } from '@app/core/storage'
import { ContentError } from './errors.ts'
import { alertStuckDeletion } from './jobs/cleanup.ts'
import { convert } from './jobs/convert.ts'
import { deleteAccount, deleteStoredFiles } from './jobs/delete.ts'
import { exportData } from './jobs/export-data.ts'
import { importFile } from './jobs/import.ts'

const MINUTE = 60_000
const HANDLERS: Record<JobKind, { limit: number; run: (job: Job, signal: AbortSignal) => Promise<void> }> = {
  import: { limit: MINUTE, run: importFile },
  convert: { limit: 4 * MINUTE, run: convert },
  export_data: { limit: 10 * MINUTE, run: exportData },
  delete_files: { limit: 10 * MINUTE, run: deleteStoredFiles },
  delete_account: { limit: 10 * MINUTE, run: deleteAccount },
}

/** The jobs in progress, so a shutdown can hand them back. */
export const active = new Set<Job>()

/** Runs one job from start to end. Returns false when the queue is empty. */
export async function runNext(): Promise<boolean> {
  const job = await claimJob()
  if (!job) return false
  active.add(job)
  const started = Date.now()
  const handler = HANDLERS[job.kind as JobKind]
  const signal = AbortSignal.timeout(handler.limit)
  const renew = setInterval(() => void renewClaim(job).catch(() => {}), MINUTE)
  const entry = { event: 'job', id: job.id, action: job.kind, userId: job.owner_id } as const
  try {
    // The race covers steps that do not listen to the signal themselves.
    await Promise.race([
      handler.run(job, signal),
      new Promise<never>((_, reject) => signal.addEventListener('abort', () => reject(signal.reason as Error), { once: true })),
    ])
    log({ ...entry, code: 'OK', ms: Date.now() - started })
  } catch (e) {
    const code = e instanceof ContentError ? e.code : signal.aborted ? 'TIMED_OUT' : e instanceof StorageError ? 'STORAGE_FAILED' : 'UNKNOWN'
    const chapterId = e instanceof ContentError ? e.chapterId : undefined
    const result = await failJob(job, code, { retry: !(e instanceof ContentError), ...(chapterId && { chapterId }) })
    log({ ...entry, code, ms: Date.now() - started, error: describeError(e) })
    if (result === 'failed' && job.kind.startsWith('delete')) await alertStuckDeletion()
  } finally {
    clearInterval(renew)
    active.delete(job)
  }
  return true
}
