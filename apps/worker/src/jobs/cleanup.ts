import { db, sql } from '@app/core/db'
import { proposalPath } from '@app/core/imports'
import { describeError, log } from '@app/core/log'
import { alertOwner } from '@app/core/mail'
import { removeFiles } from '@app/core/storage'
import { deleteUser } from './delete.ts'

const ago = (interval: string) => sql<Date>`now() - ${interval}::interval`

const steps: Record<string, () => Promise<unknown>> = {
  async deadJobs() {
    const dead = await db().updateTable('jobs')
      .set({ status: 'failed', error_code: 'TIMED_OUT', finished_at: sql`now()`, locked_until: null })
      .where('status', '=', 'running').where('locked_until', '<', sql<Date>`now()`).whereRef('attempts', '>=', 'max_attempts')
      .returning('kind').execute()
    if (dead.some((j) => j.kind.startsWith('delete'))) await alertStuckDeletion()
  },
  async expiredFiles() {
    const jobs = await db().selectFrom('jobs').select(['id', 'file_path'])
      .where('status', '=', 'ready').where('expires_at', '<', sql<Date>`now()`).where('file_path', 'is not', null).limit(1000).execute()
    if (!jobs.length) return
    await removeFiles(jobs.map((j) => j.file_path!))
    await db().updateTable('jobs').set({ file_path: null }).where('id', 'in', jobs.map((j) => j.id)).execute()
  },
  async abandonedImports() {
    const jobs = await db().selectFrom('jobs').select(['id', 'params'])
      .where('kind', '=', 'import').where('created_at', '<', ago('24 hours')).where('status', '!=', 'running').limit(1000).execute()
    if (!jobs.length) return
    await removeFiles(jobs.map((j) => (j.params as { path: string }).path).flatMap((p) => [p, proposalPath(p)]))
    await db().deleteFrom('jobs').where('id', 'in', jobs.map((j) => j.id)).execute()
  },
  async unfinishedAccounts() {
    const { rows } = await sql<{ id: string }>`select id from app.unfinished_users() as id limit 100`.execute(db())
    for (const { id } of rows) await deleteUser(id)
  },
  // PRD 11.3 sets each of these periods.
  oldRows: () => Promise.all([
    db().deleteFrom('rate_limits').where('window_end', '<', sql<Date>`now()`).execute(),
    db().deleteFrom('reports').where('created_at', '<', ago('12 months')).execute(),
    db().deleteFrom('admin_activity').where('created_at', '<', ago('12 months')).execute(),
    db().deleteFrom('deleted_users').where('deleted_at', '<', ago('30 days')).execute(),
    db().deleteFrom('sessions').where('last_active_at', '<', ago('90 days')).execute(),
    db().deleteFrom('jobs').where('kind', 'in', ['delete_files', 'export_data'])
      .where('status', 'in', ['ready', 'failed']).where('file_path', 'is', null).where('finished_at', '<', ago('30 days')).execute(),
  ]),
  async failureAlert() {
    const stats = await db().selectFrom('jobs').where('kind', '=', 'convert').where('finished_at', '>', ago('1 hour'))
      .select((eb) => [eb.fn.countAll<number>().as('total'), eb.fn.countAll<number>().filterWhere('status', '=', 'failed').as('failed')])
      .executeTakeFirstOrThrow()
    if (stats.total < 5 || stats.failed / stats.total <= 0.05) return
    const due = await db().updateTable('worker_status').set({ failure_alert_at: sql`now()` })
      .where((eb) => eb.or([eb('failure_alert_at', 'is', null), eb('failure_alert_at', '<', ago('1 hour'))]))
      .returning('id').executeTakeFirst()
    if (due) await alertOwner('Conversions are failing', `${stats.failed} of ${stats.total} conversions failed in the last hour. See Admin, Activity.`)
  },
}

export const alertStuckDeletion = () =>
  alertOwner('A deletion is stuck', 'A deletion job failed on every attempt. Check the worker log and the jobs table.').catch(() => {})

/** Runs every 10 minutes. One failing step does not stop the others. */
export async function cleanup(): Promise<void> {
  for (const [action, run] of Object.entries(steps)) {
    await run().catch((e: unknown) => log({ event: 'error', action, error: describeError(e) }))
  }
}
