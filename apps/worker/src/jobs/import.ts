import { finishJob, type Job } from '@app/core/jobs'
import { proposalPath } from '@app/core/imports'
import { getFile, putFile, removeFiles } from '@app/core/storage'
import { readInChild } from '../import/run.ts'

export async function importFile(job: Job, signal: AbortSignal): Promise<void> {
  const { path, type, language } = job.params as { path: string; type: string; language: string }
  const proposal = await readInChild(await getFile(path), type, language, signal)
  await putFile(proposalPath(path), Buffer.from(JSON.stringify(proposal)), 'application/json')
  // Canceled while we were reading: leave nothing behind.
  if (!(await finishJob(job))) await removeFiles([path, proposalPath(path)])
}
