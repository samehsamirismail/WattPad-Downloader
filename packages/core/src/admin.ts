import 'server-only'
import type { z } from 'zod'
import type {
  ActivityItem, AdminUser, FailureItem, FoundStory, OpenedStory, ReportCreate, ReportDetail, ReportItem, ReportUpdate,
} from '@app/shared/schemas'
import { randomReference } from './crypto.ts'
import { asUser, db, sql, type Actor } from './db.ts'
import { AppError } from './errors.ts'
import { checkLimit } from './limits.ts'

/** The public report form (FR37). */
export async function createReport(body: z.infer<typeof ReportCreate>, ip: string): Promise<{ reference: string }> {
  await checkLimit('report', ip)
  const reference = randomReference()
  await db().insertInto('reports')
    .values({ reference, reporter_name: body.name, reporter_email: body.email, description: body.description }).execute()
  return { reference }
}

export const listReports = (admin: Actor, status?: string): Promise<ReportItem[]> => asUser(admin, async (tx) => {
  let q = tx.selectFrom('reports').select(['id', 'reference', 'reporter_name', 'status', 'created_at', 'story_id'])
    .orderBy('created_at', 'desc').limit(200)
  if (status) q = q.where('status', '=', status)
  return (await q.execute()).map((r) => ({
    id: r.id, reference: r.reference, reporterName: r.reporter_name, status: r.status as ReportItem['status'],
    createdAt: r.created_at.toISOString(), storyId: r.story_id,
  }))
})

export const getReport = (admin: Actor, id: string): Promise<ReportDetail> => asUser(admin, async (tx) => {
  const r = await tx.selectFrom('reports').selectAll().where('id', '=', id).executeTakeFirst()
  if (!r) throw new AppError('NOT_FOUND')
  const { rows } = await sql<{ story_id: string; title: string; owner_id: string; blocked_at: Date | null; blocked_reason: string | null }>`
    select * from app.admin_story_summary(${id})`.execute(tx)
  const s = rows[0]
  return {
    id: r.id, reference: r.reference, reporterName: r.reporter_name, reporterEmail: r.reporter_email,
    description: r.description, status: r.status as ReportDetail['status'], decision: r.decision,
    createdAt: r.created_at.toISOString(), decidedAt: r.decided_at?.toISOString() ?? null, storyId: r.story_id,
    story: s ? {
      id: s.story_id, title: s.title, ownerId: s.owner_id,
      blockedAt: s.blocked_at?.toISOString() ?? null, blockedReason: s.blocked_reason,
    } : null,
  }
})

export async function updateReport(admin: Actor, id: string, body: z.infer<typeof ReportUpdate>): Promise<ReportDetail> {
  await asUser(admin, (tx) =>
    sql`select app.admin_update_report(${id}, ${body.status}, ${body.decision}, ${body.storyId})`.execute(tx))
  return getReport(admin, id)
}

export const findStory = (admin: Actor, report: string, q: string, reason: string): Promise<FoundStory[]> =>
  asUser(admin, async (tx) => {
    const { rows } = await sql<{ story_id: string; title: string; author_name: string; owner_id: string; created_at: Date }>`
      select * from app.admin_find_story(${report}, ${q}, ${reason})`.execute(tx)
    return rows.map((s) => ({
      id: s.story_id, title: s.title, authorName: s.author_name, ownerId: s.owner_id, createdAt: s.created_at.toISOString(),
    }))
  })

export const openStory = (admin: Actor, report: string, reason: string): Promise<OpenedStory> =>
  asUser(admin, async (tx) => {
    const { rows } = await sql<{ story: OpenedStory }>`select app.admin_open_story(${report}, ${reason}) as story`.execute(tx)
    return rows[0]!.story
  })

export const setStoryBlock = (admin: Actor, story: string, blocked: boolean, reason: string) =>
  asUser(admin, (tx) => sql`select app.admin_set_story_block(${story}, ${blocked}, ${reason})`.execute(tx))

export const findUser = (admin: Actor, q: string): Promise<AdminUser[]> => asUser(admin, async (tx) => {
  const { rows } = await sql<{
    user_id: string; display_name: string; email: string | null; phone: string | null
    role: string; status: string; status_reason: string | null; created_at: Date
  }>`select * from app.admin_find_user(${q})`.execute(tx)
  return rows.map((u) => ({
    id: u.user_id, displayName: u.display_name, email: u.email || null, phone: u.phone ? `+${u.phone}` : null,
    role: u.role, status: u.status, statusReason: u.status_reason, createdAt: u.created_at.toISOString(),
  }))
})

export const setUserStatus = (admin: Actor, target: string, status: string, reason: string) =>
  asUser(admin, (tx) => sql`select app.admin_set_user_status(${target}, ${status}, ${reason})`.execute(tx))

export const listActivity = (admin: Actor): Promise<ActivityItem[]> => asUser(admin, async (tx) =>
  (await tx.selectFrom('admin_activity').selectAll().orderBy('created_at', 'desc').limit(200).execute()).map((a) => ({
    id: a.id, adminId: a.admin_id, action: a.action, targetType: a.target_type, targetId: a.target_id,
    reason: a.reason, createdAt: a.created_at.toISOString(),
  })))

export const listFailures = (admin: Actor): Promise<FailureItem[]> => asUser(admin, async (tx) => {
  const { rows } = await sql<{ error_code: string; last_day: number; last_30_days: number }>`
    select * from app.admin_failures()`.execute(tx)
  return rows.map((f) => ({ errorCode: f.error_code, lastDay: Number(f.last_day), last30Days: Number(f.last_30_days) }))
})
