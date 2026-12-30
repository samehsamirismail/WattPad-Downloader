import type { JobErrorCode } from '@app/shared/errors'

/** A problem with the content itself. Trying again would fail the same way, so the job is not retried. */
export class ContentError extends Error {
  readonly code: JobErrorCode
  readonly chapterId: string | undefined
  constructor(code: JobErrorCode, chapterId?: string) {
    super(code)
    this.code = code
    this.chapterId = chapterId
  }
}
