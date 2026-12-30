import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import { asUser, sql, type Actor } from './db.ts'
import { AppError } from './errors.ts'
import { checkLimit } from './limits.ts'
import { log } from './log.ts'

export interface Claims {
  sub: string
  session_id: string
  aal: string
  email?: string
  phone?: string
}

export interface CurrentUser extends Actor {
  sessionId: string
  email: string | null
  phone: string | null
  hasProfile: boolean
  displayName: string
  role: 'user' | 'admin'
  status: 'active' | 'suspended' | 'deleting'
  statusReason: string | null
  authenticatedAt: Date
  adminActiveAt: Date | null
}

export interface Allow { unfinished?: boolean; suspended?: boolean }

export async function readClaims(client: SupabaseClient, token?: string): Promise<Claims | null> {
  const { data, error } = await client.auth.getClaims(token)
  return error || !data ? null : (data.claims as unknown as Claims)
}

/** The guard of ARCHITECTURE 8.4. The checks run in order and stop at the first failure. */
export async function requireUser(client: SupabaseClient, allow: Allow = {}): Promise<CurrentUser> {
  const claims = await readClaims(client)
  if (!claims) throw new AppError('SIGN_IN_REQUIRED')
  const actor = { id: claims.sub, aal: claims.aal }

  const { session, profile } = await asUser(actor, async (tx) => {
    const session = await tx.selectFrom('sessions')
      .select(['authenticated_at', 'admin_active_at', 'last_active_at'])
      .where('id', '=', claims.session_id).where('revoked_at', 'is', null).executeTakeFirst()
    if (session && session.last_active_at.getTime() < Date.now() - 60_000) {
      await tx.updateTable('sessions').set({ last_active_at: sql`now()` }).where('id', '=', claims.session_id).execute()
    }
    const profile = await tx.selectFrom('profiles').selectAll().executeTakeFirst()
    return { session, profile }
  })
  if (!session || profile?.status === 'deleting') throw new AppError('SIGN_IN_REQUIRED')
  if (!profile && !allow.unfinished) throw new AppError('ACCOUNT_UNFINISHED')
  if (profile?.status === 'suspended' && !allow.suspended) throw new AppError('ACCOUNT_SUSPENDED')
  await checkLimit('general', claims.sub)

  return {
    ...actor,
    sessionId: claims.session_id,
    email: claims.email || null,
    phone: claims.phone ? `+${claims.phone.replace(/^\+/, '')}` : null,
    hasProfile: Boolean(profile),
    displayName: profile?.display_name ?? '',
    role: (profile?.role ?? 'user') as CurrentUser['role'],
    status: (profile?.status ?? 'active') as CurrentUser['status'],
    statusReason: profile?.status_reason ?? null,
    authenticatedAt: session.authenticated_at,
    adminActiveAt: session.admin_active_at,
  }
}

const ADMIN_IDLE_MS = 30 * 60_000

/** Everyone who is not an admin gets the ordinary "Page not found" answer. */
export async function requireAdminRole(client: SupabaseClient): Promise<CurrentUser> {
  const user = await requireUser(client).catch((e: unknown) => {
    if (e instanceof AppError && e.code !== 'RATE_LIMITED') throw new AppError('NOT_FOUND')
    throw e
  })
  if (user.role !== 'admin') {
    log({ event: 'security', action: 'admin_refused', userId: user.id })
    throw new AppError('NOT_FOUND')
  }
  return user
}

/** Admin role, a completed second factor, and an admin request within the last 30 minutes (SEC3). */
export async function requireAdmin(client: SupabaseClient): Promise<CurrentUser> {
  const user = await requireAdminRole(client)
  const last = user.adminActiveAt?.getTime() ?? 0
  if (user.aal !== 'aal2' || Date.now() - last > ADMIN_IDLE_MS) throw new AppError('SECOND_FACTOR_REQUIRED')
  if (Date.now() - last > 30_000) {
    await asUser(user, (tx) =>
      tx.updateTable('sessions').set({ admin_active_at: sql`now()` }).where('id', '=', user.sessionId).execute())
  }
  return user
}

/** Sensitive changes need proof of identity from the last 10 minutes (ARCHITECTURE 10.2). */
export function requireRecentSignIn(user: CurrentUser): void {
  if (Date.now() - user.authenticatedAt.getTime() > 10 * 60_000) throw new AppError('RECENT_SIGN_IN_REQUIRED')
}
