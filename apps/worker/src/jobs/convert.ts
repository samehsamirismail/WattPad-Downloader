import type { ConversionRequest } from '@app/shared/schemas'
import { finishJob, type Job } from '@app/core/jobs'
import { FILE_DAYS } from '@app/shared/limits'
import { putFile, removeFiles, StorageError } from '@app/core/storage'
import { loadBook } from '../book.ts'
import { coverImage } from '../cover.ts'
import { makeEpub } from '../epub/make.ts'
import { makePdf } from '../pdf/make.ts'

export async function convert(job: Job, signal: AbortSignal): Promise<void> {
  const options = job.params as ConversionRequest
  const book = await loadBook(job.story_id!)
  if (!book) return
  const data = options.format === 'epub'
    ? makeEpub(book, await coverImage(book, signal))
    : await makePdf(book, options, signal)
  signal.throwIfAborted()
  const path = `files/${job.owner_id}/${job.story_id}/${job.id}.${options.format}`
  await putFile(path, data, options.format === 'epub' ? 'application/epub+zip' : 'application/pdf')
  // The story was deleted or another worker took over, so nobody will ask for this file.
  if (!(await finishJob(job, { path, size: data.length, days: FILE_DAYS }))) {
    await removeFiles([path]).catch((e: unknown) => { if (!(e instanceof StorageError)) throw e })
  }
}
