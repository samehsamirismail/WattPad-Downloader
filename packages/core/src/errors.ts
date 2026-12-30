import { ERROR_STATUS, errorText, type ErrorCode } from '@app/shared/errors'

interface Extra { retryAt?: Date; fields?: Record<string, string>; details?: unknown }

/** An expected problem. Anything else that is thrown becomes INTERNAL. */
export class AppError extends Error {
  readonly code: ErrorCode
  readonly status: number
  readonly extra: Extra
  constructor(code: ErrorCode, extra: Extra = {}) {
    super(errorText(code, extra.retryAt))
    this.code = code
    this.status = ERROR_STATUS[code]
    this.extra = extra
  }
}

/** Turns the error codes raised by our database functions into AppErrors. */
export function fromDatabase(e: unknown): unknown {
  const code = (e as { code?: string } | null)?.code
  if (code === 'AP404') return new AppError('NOT_FOUND')
  if (code === 'AP400') return new AppError('INVALID_INPUT')
  return e
}
