import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { ExportView, Me, SessionItem } from '@app/shared/schemas'
import { conversionStatus } from './conversions.ts'
import { asUser, sql } from './db.ts'
import { requireRecentSignIn, type CurrentUser } from './guard.ts'
import { log } from './log.ts'

export const getMe = (user: CurrentUser): Promise<Me> => asUser(user, async (tx) => ({
  id: user.id, displayName: user.displayName, email: user.email, phone: user.phone, role: user.role, status: user.status,
  methods: await tx.selectFrom('sign_in_methods').select(['id', 'provider']).orderBy('created_at').execute() as Me['methods'],
}))

export async function setDisplayName(user: CurrentUser, displayName: string): Promise<Me> {
  await asUser(user, (tx) => tx.updateTable('profiles').set({ display_name: displayName }).where('user_id', '=', user.id).execute())
  return getMe({ ...user, displayName })
}

export const listSessions = (user: CurrentUser): Promise<SessionItem[]> => asUser(user, async (tx) => {
  const rows = await tx.selectFrom('sessions').select(['id', 'device_label', 'last_active_at'])
    .where('revoked_at', 'is', null).where('last_active_at', '>', sql<Date>`now() - interval '90 days'`)
    .orderBy('last_active_at', 'desc').limit(100).execute()
  return rows.map((s) => ({
    id: s.id, deviceLabel: s.device_label, lastActiveAt: s.last_active_at.toISOString(), current: s.id === user.sessionId,
  }))
})

export const latestExport = (user: CurrentUser): Promise<ExportView | null> => asUser(user, async (tx) => {
  const job = await tx.selectFrom('jobs').select(['id', 'status', 'expires_at', 'file_path', 'created_at'])
    .where('kind', '=', 'export_data').orderBy('created_at', 'desc').limit(1).executeTakeFirst()
  if (!job) return null
  const status = conversionStatus(job)
  return {
    id: job.id, status: status === 'converting' ? 'running' : status,
    createdAt: job.created_at.toISOString(), expiresAt: job.expires_at?.toISOString() ?? null,
  }
})

/** Starts a copy of the user's data (FR35). A copy already in progress is returned instead of a second one. */
export async function requestExport(user: CurrentUser): Promise<ExportView> {
  await asUser(user, (tx) => tx.insertInto('jobs').values({ kind: 'export_data', owner_id: user.id, max_attempts: 20 })
    .onConflict((c) => c.doNothing()).execute())
  return (await latestExport(user))!
}

/** Ends access at once. The worker removes everything afterwards (ARCHITECTURE 14.3). */
export async function deleteAccount(client: SupabaseClient, user: CurrentUser): Promise<void> {
  requireRecentSignIn(user)
  await asUser(user, (tx) => sql`select app.start_account_deletion()`.execute(tx))
  log({ event: 'security', action: 'account_deletion', userId: user.id })
  await client.auth.signOut({ scope: 'global' })
}
