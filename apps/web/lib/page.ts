import 'server-only'
import { cache } from 'react'
import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { Id } from '@app/shared/schemas'
import { AppError } from '@app/core/errors'
import { requireAdmin, requireUser, type Allow, type CurrentUser } from '@app/core/guard'
import { sessionClient } from './request.ts'

// Layouts and pages of one request share the same answer.
const load = cache(async (): Promise<{ user: CurrentUser } | { error: AppError }> => {
  try {
    return { user: await requireUser(await sessionClient(), { unfinished: true, suspended: true }) }
  } catch (e) {
    if (e instanceof AppError) return { error: e }
    throw e
  }
})

/** The guard for pages. It makes the same checks as the API and answers with a redirect. */
export async function pageUser(allow: Allow = {}): Promise<CurrentUser> {
  const result = await load()
  if ('error' in result) {
    if (result.error.code === 'SIGN_IN_REQUIRED') {
      const path = (await headers()).get('x-path') ?? ''
      redirect(path && path !== '/library' ? `/sign-in?next=${encodeURIComponent(path)}` : '/sign-in')
    }
    throw result.error
  }
  if (!result.user.hasProfile && !allow.unfinished) redirect('/finish')
  if (result.user.status === 'suspended' && !allow.suspended) redirect('/suspended')
  return result.user
}

/** For pages that look different when someone is signed in, and work either way. */
export async function maybeUser(): Promise<CurrentUser | null> {
  const result = await load()
  return 'user' in result && result.user.hasProfile && result.user.status === 'active' ? result.user : null
}

export async function pageAdmin(): Promise<CurrentUser> {
  try {
    return await requireAdmin(await sessionClient())
  } catch (e) {
    if (e instanceof AppError && e.code === 'SECOND_FACTOR_REQUIRED') redirect('/admin-verify')
    if (e instanceof AppError && e.code === 'NOT_FOUND') notFound()
    throw e
  }
}

/** Runs a read for a page. Missing and not yours look the same. */
export async function orNotFound<T>(id: string, read: (id: string) => Promise<T>): Promise<T> {
  if (!Id.safeParse(id).success) notFound()
  try {
    return await read(id)
  } catch (e) {
    if (e instanceof AppError && e.code === 'NOT_FOUND') notFound()
    throw e
  }
}
