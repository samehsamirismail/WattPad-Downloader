import 'server-only'
import { randomBytes } from 'node:crypto'
import { unstable_rethrow } from 'next/navigation'
import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import type { ErrorBody } from '@app/shared/errors'
import { Id } from '@app/shared/schemas'
import type { Visitor } from '@app/core/auth'
import { webEnv } from '@app/core/env'
import { AppError } from '@app/core/errors'
import { requireAdmin, requireUser, type Allow, type CurrentUser } from '@app/core/guard'
import { checkLimit, type Rule } from '@app/core/limits'
import { describeError, log } from '@app/core/log'
import { sessionClient, visitorFrom } from './request.ts'

export interface Ctx { req: Request; client: SupabaseClient; visitor: Visitor; params: Record<string, string>; userId?: string }
export type UserCtx = Ctx & { user: CurrentUser }
type NextContext = { params: Promise<Record<string, string>> }
type Handler<C> = (ctx: C) => Promise<Response>

/** Request ID, origin check, errors in one format, and one log line (ARCHITECTURE 10.3). */
function route(pattern: string, run: Handler<Ctx>) {
  return async (req: Request, next: NextContext): Promise<Response> => {
    const id = `req_${randomBytes(6).toString('hex')}`
    const started = Date.now()
    const ctx = { req, params: await next.params, visitor: visitorFrom(req.headers) } as Ctx
    let res: Response
    let code: string | undefined
    try {
      if (req.method !== 'GET' && req.headers.get('origin') !== webEnv().APP_ORIGIN) {
        log({ event: 'security', id, action: 'refused_origin' })
        throw new AppError('BAD_ORIGIN')
      }
      ctx.client = await sessionClient()
      res = await run(ctx)
    } catch (e) {
      unstable_rethrow(e)
      const known = toAppError(e)
      code = known.code
      if (code === 'INTERNAL') log({ event: 'error', id, route: pattern, error: describeError(e) })
      res = errorResponse(known, id)
    }
    log({
      event: 'request', id, route: `${req.method} ${pattern}`, status: res.status, ms: Date.now() - started,
      ...(ctx.userId && { userId: ctx.userId }), ...(code && { code }),
    })
    return res
  }
}

/** Anyone may call it, within a limit for their address. */
export const publicRoute = (pattern: string, run: Handler<Ctx>, rule: Rule = 'general') => route(pattern, async (ctx) => {
  await checkLimit(rule, ctx.visitor.ip)
  return run(ctx)
})

export const userRoute = (pattern: string, run: Handler<UserCtx>, allow: Allow = {}) => route(pattern, async (ctx) => {
  const user = await requireUser(ctx.client, allow)
  ctx.userId = user.id
  return run({ ...ctx, user })
})

export const adminRoute = (pattern: string, run: Handler<UserCtx>) => route(pattern, async (ctx) => {
  const user = await requireAdmin(ctx.client)
  ctx.userId = user.id
  return run({ ...ctx, user })
})

export function toAppError(e: unknown): AppError {
  if (e instanceof AppError) return e
  if (e instanceof z.ZodError) {
    const fields: Record<string, string> = {}
    for (const i of e.issues) fields[i.path.join('.') || 'form'] ??= i.message
    return new AppError('INVALID_INPUT', { fields })
  }
  const code = (e as { code?: string } | null)?.code
  const down = ['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN', '57P01', '53300']
  return new AppError(code && down.includes(code) ? 'UNAVAILABLE' : 'INTERNAL')
}

function errorResponse(e: AppError, reference: string): Response {
  const { retryAt, fields, details } = e.extra
  const body: ErrorBody & { error: { details?: unknown } } = {
    error: {
      code: e.code, message: e.message, retryAt: retryAt?.toISOString() ?? null, fields: fields ?? null, reference,
      ...(details !== undefined && { details }),
    },
  }
  const wait = retryAt && Math.max(1, Math.ceil((retryAt.getTime() - Date.now()) / 1000))
  return Response.json(body, { status: e.status, ...(wait && { headers: { 'Retry-After': String(wait) } }) })
}

/** Sends only what the schema names, so an internal column cannot leak by accident. */
export const json = <T extends z.ZodType>(schema: T, body: z.input<T>, status = 200) =>
  Response.json(schema.parse(body), { status })
export const list = <T extends z.ZodType>(item: T, items: z.input<T>[]) =>
  json(z.object({ items: z.array(item), nextCursor: z.null() }), { items, nextCursor: null })
export const done = () => new Response(null, { status: 204 })
export const nextStep = (next: string) => Response.json({ next })

/** Stops reading as soon as the body passes the limit. */
export async function readBody(req: Request, maxBytes: number): Promise<Buffer> {
  if (Number(req.headers.get('content-length') ?? 0) > maxBytes) throw new AppError('FILE_TOO_LARGE')
  const chunks: Uint8Array[] = []
  let size = 0
  const reader = req.body?.getReader()
  while (reader) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > maxBytes) {
      await reader.cancel()
      throw new AppError('FILE_TOO_LARGE')
    }
    chunks.push(value)
  }
  return Buffer.concat(chunks)
}

export async function readJson<T extends z.ZodType>(req: Request, schema: T, maxBytes = 100_000): Promise<z.infer<T>> {
  let body: unknown
  try {
    body = JSON.parse((await readBody(req, maxBytes)).toString('utf8'))
  } catch (e) {
    throw e instanceof AppError ? e : new AppError('INVALID_INPUT')
  }
  return schema.parse(body)
}

export async function readFile(req: Request, maxBytes: number): Promise<{ name: string; bytes: Buffer }> {
  // The form wrapping adds a little to the size of the file.
  const raw = await readBody(req, maxBytes + 10_000)
  const form = await new Response(new Uint8Array(raw), { headers: { 'content-type': req.headers.get('content-type') ?? '' } })
    .formData().catch(() => null)
  const file = form?.get('file')
  if (!(file instanceof File)) throw new AppError('INVALID_INPUT')
  if (file.size > maxBytes) throw new AppError('FILE_TOO_LARGE')
  return { name: file.name, bytes: Buffer.from(await file.arrayBuffer()) }
}

/** An ID that is not even a UUID gets the same answer as one that does not exist. */
export function idFrom(ctx: Ctx): string {
  const id = Id.safeParse(ctx.params.id)
  if (!id.success) throw new AppError('NOT_FOUND')
  return id.data
}
