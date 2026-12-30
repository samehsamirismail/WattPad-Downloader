import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import { sql } from '../support/client.ts'

/** Uses the worker's login and its own code. A stopped worker is best, but a running one does no harm: these jobs are scheduled far away. */
process.env.DATABASE_URL = 'postgresql://app_worker:local-only@127.0.0.1:54322/postgres'
vi.resetModules()
const { failJob, finishJob } = await import('../../packages/core/src/jobs.ts')
const { db } = await import('../../packages/core/src/db.ts')
const user = randomUUID()
const add = async (over = '') => (await sql<{ id: string }>(`insert into app.jobs (kind, owner_id, params, max_attempts, run_at) values ('delete_files', $1, '{}', 2, now() + interval '1 day') returning id ${over}`, [user]))[0]!.id
const claim = async (id: string, attempts: number) => (await sql(`update app.jobs set status = 'running', attempts = ${attempts}, locked_until = now() + interval '5 minutes' where id = $1 returning *`, [id]))[0] as never

beforeAll(() => sql(`insert into auth.users (id, email, aud, role) values ($1, $2, 'authenticated', 'authenticated')`, [user, `${user}@zebrafish.test`]))
afterAll(async () => { await sql('delete from app.jobs where owner_id = $1', [user]); await sql('delete from auth.users where id = $1', [user]); await db().destroy() })

test('a failed job runs once more and then stays failed (FR27)', async () => {
  const id = await add()
  expect(await failJob(await claim(id, 1), 'UNKNOWN', { retry: true })).toBe('waiting')
  expect(await failJob(await claim(id, 2), 'UNKNOWN', { retry: true })).toBe('failed')
})
test('a problem in the text itself is not tried again', async () => {
  expect(await failJob(await claim(await add(), 1), 'CHAPTER_UNREADABLE', { retry: false })).toBe('failed')
})
test('an attempt that lost its claim cannot write a result', async () => {
  const id = await add()
  const old = await claim(id, 1)
  await claim(id, 2)
  expect(await finishJob(old)).toBe(false)
})
