import type { ErrorBody, ErrorCode } from './errors.ts'

export class ApiError extends Error {
  readonly code: ErrorCode
  readonly retryAt: string | null
  readonly fields: Record<string, string> | null
  readonly reference: string
  readonly details: unknown

  constructor(
    code: ErrorCode, message: string, retryAt: string | null = null,
    fields: Record<string, string> | null = null, reference = '', details: unknown = null,
  ) {
    super(message)
    this.code = code
    this.retryAt = retryAt
    this.fields = fields
    this.reference = reference
    this.details = details
  }
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Calls `/api/v1`. Reads are retried twice on network errors and 503 (ARCHITECTURE 13.2). */
export async function api<T>(method: Method, path: string, body?: unknown): Promise<T> {
  const isForm = body instanceof FormData
  for (let attempt = 0; ; attempt++) {
    const canRetry = method === 'GET' && attempt < 2
    let res: Response
    try {
      res = await fetch(`/api/v1${path}`, {
        method,
        headers: body === undefined || isForm ? {} : { 'content-type': 'application/json' },
        body: body === undefined ? null : isForm ? body : JSON.stringify(body),
      })
    } catch {
      if (canRetry) { await wait(500 * (attempt + 1)); continue }
      throw new ApiError('UNAVAILABLE', 'Network error')
    }
    if (res.status === 503 && canRetry) { await wait(500 * (attempt + 1)); continue }
    if (res.status === 204) return undefined as T
    const data = await res.json().catch(() => null)
    if (res.ok) return data as T
    throw toApiError(data)
  }
}

export function toApiError(data: unknown): ApiError {
  const e = (data as (ErrorBody & { error: { details?: unknown } }) | null)?.error
  return e
    ? new ApiError(e.code, e.message, e.retryAt, e.fields, e.reference, e.details)
    : new ApiError('INTERNAL', 'Unexpected answer')
}
