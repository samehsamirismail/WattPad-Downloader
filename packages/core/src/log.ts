import 'server-only'

/** The only fields a log line may hold (NFR8). Never add titles, text, addresses or codes. */
interface Entry {
  event: 'request' | 'job' | 'security' | 'error' | 'start' | 'stop' | 'cleanup'
  id?: string
  route?: string
  status?: number
  ms?: number
  userId?: string
  code?: string
  action?: string
  count?: number
  error?: { type: string; stack: string }
}

export function log(entry: Entry): void {
  const { event, id, route, status, ms, userId, code, action, count, error } = entry
  process.stdout.write(
    `${JSON.stringify({ time: new Date().toISOString(), event, id, route, status, ms, userId, code, action, count, error })}\n`)
}

/** Type and stack only. The message is dropped because it can contain user text. */
export function describeError(e: unknown): { type: string; stack: string } {
  if (!(e instanceof Error)) return { type: typeof e, stack: '' }
  const code = (e as { code?: unknown }).code
  return {
    type: typeof code === 'string' ? `${e.name}:${code}` : e.name,
    stack: (e.stack ?? '').split('\n').filter((l) => /^\s+at /.test(l)).slice(0, 12).join('\n'),
  }
}
