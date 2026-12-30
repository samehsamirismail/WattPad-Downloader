import 'server-only'
import { db, sql } from './db.ts'

export const pingDatabase = () => sql`select 1`.execute(db())

export async function workerHealthy(): Promise<boolean> {
  const { rows } = await sql<{ alive: boolean; queue_ok: boolean }>`select * from app.worker_health()`.execute(db())
  return Boolean(rows[0]?.alive && rows[0].queue_ok)
}
