import { randomUUID } from 'node:crypto'
import pg from 'pg'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { sql } from '../support/client.ts'

/** The database refuses on its own, even if the API had a mistake (SEC5, SEC14). */
const connect = async (login: string) => {
  const c = new pg.Client({ connectionString: `postgresql://${login}:local-only@127.0.0.1:54322/postgres` })
  await c.connect()
  return c
}
let api: pg.Client, worker: pg.Client
const a = randomUUID(), b = randomUUID()
const ids: Record<string, string> = {}
const as = async (user: string | null, text: string, values: unknown[] = [], aal = 'aal1') => {
  await api.query('begin')
  try {
    await api.query("select set_config('app.user_id', $1, true), set_config('app.aal', $2, true)", [user ?? '', aal])
    const r = await api.query(text, values)
    await api.query('commit')
    return r
  } catch (e) { await api.query('rollback'); throw e }
}

beforeAll(async () => {
  ;[api, worker] = await Promise.all([connect('app_api'), connect('app_worker')])
  for (const id of [a, b]) {
    await sql(`insert into auth.users (id, email, aud, role) values ($1, $2, 'authenticated', 'authenticated')`, [id, `${id}@zebrafish.test`])
    await as(id, 'insert into app.profiles (user_id, display_name) values ($1, $2)', [id, 'x'])
    const s = await as(id, `insert into app.stories (owner_id, title, author_name, language) values ($1, 'T', 'A', 'en') returning id`, [id])
    ids[id] = s.rows[0].id
    await as(id, `insert into app.chapters (story_id, owner_id, position, title, html, word_count) values ($1, $2, 1, 'c', '', 0)`, [ids[id], id])
  }
})
afterAll(async () => {
  await sql('delete from auth.users where id = any($1)', [[a, b]])
  await Promise.all([api.end(), worker.end()])
})

test('every table in the app schema has row-level security', async () => {
  const open = await sql(`select relname from pg_class where relnamespace = 'app'::regnamespace and relkind in ('r', 'p') and not relrowsecurity`)
  expect(open).toEqual([])
})
describe('one user cannot reach another', () => {
  test('reads show only their own rows, and none without a user', async () => {
    for (const t of ['stories', 'chapters', 'profiles']) {
      expect((await as(a, `select * from app.${t}`)).rowCount).toBe(1)
      expect((await as(null, `select * from app.${t}`)).rowCount).toBe(0)
    }
  })
  test('updates and deletes touch nothing', async () => {
    expect((await as(b, `update app.stories set title = 'mine' where id = $1`, [ids[a]])).rowCount).toBe(0)
    expect((await as(b, 'delete from app.chapters where story_id = $1', [ids[a]])).rowCount).toBe(0)
  })
  test('rows cannot be given to, or placed inside, someone else', async () => {
    await expect(as(b, `insert into app.stories (owner_id, title, author_name, language) values ($1, 'T', 'A', 'en')`, [a])).rejects.toThrow(/row-level security/)
    await expect(as(b, `insert into app.chapters (story_id, owner_id, position, title, html, word_count) values ($1, $2, 2, 'c', '', 0)`, [ids[a], b])).rejects.toThrow(/foreign key/)
    await expect(as(b, `insert into app.jobs (kind, owner_id, story_id, params, max_attempts) values ('convert', $2, $1, '{}', 2)`, [ids[a], b])).rejects.toThrow(/foreign key/)
  })
})
test('a story is public only while it is published, not blocked, and its writer is in good standing', async () => {
  const seen = async () => [(await as(b, 'select * from app.public_stories where id = $1', [ids[a]])).rowCount,
    (await as(null, 'select * from app.public_chapters where story_id = $1', [ids[a]])).rowCount]
  await as(a, `insert into app.published_chapters (id, story_id, owner_id, position, title, html, word_count, version) values ($1, $2, $3, 1, 'c', '', 1, 1)`, [randomUUID(), ids[a], a])
  expect(await seen()).toEqual([0, 0])
  await expect(as(a, 'update app.stories set published_at = now() where id = $1', [ids[a]])).rejects.toThrow(/published_by_author/)
  await as(a, `update app.stories set published_at = now(), rights_choice = 'author' where id = $1`, [ids[a]])
  expect(await seen()).toEqual([1, 1])
  // Publishing opens the views and nothing else.
  expect((await as(b, 'select * from app.stories where id = $1', [ids[a]])).rowCount).toBe(0)
  expect((await as(b, 'select * from app.published_chapters')).rowCount).toBe(0)
  await sql('update app.stories set blocked_at = now() where id = $1', [ids[a]])
  expect(await seen()).toEqual([0, 0])
  await sql('update app.stories set blocked_at = null where id = $1', [ids[a]])
  for (const status of ['suspended', 'deleting']) {
    await sql('update app.profiles set status = $2 where user_id = $1', [a, status])
    expect(await seen()).toEqual([0, 0])
  }
  await sql(`update app.profiles set status = 'active' where user_id = $1`, [a])
  expect(await seen()).toEqual([1, 1])
  await as(a, 'update app.stories set published_at = null where id = $1', [ids[a]])
})
describe('the API login has the least access it needs', () => {
  test.each([
    ['its own role', `update app.profiles set role = 'admin'`],
    ['its own status', `update app.profiles set status = 'active'`],
    ['a block', 'update app.stories set blocked_at = null'],
    ['a job result', `update app.jobs set status = 'ready'`],
    ['the activity log', 'delete from app.admin_activity'],
    ['the schema', 'create table app.x (id int)'],
    ['the auth tables', 'select * from auth.users'],
    ['the grant function', `select app.grant_admin('${a}', true, 'x')`],
  ])('it cannot change or read %s', async (_, text) => {
    await expect(as(a, text)).rejects.toThrow(/permission denied/)
  })
  test('admin functions refuse everyone who is not an admin with a second factor', async () => {
    const calls = [`select * from app.admin_find_user('x')`, `select app.admin_set_story_block('${ids[a]}', true, 'x')`, `select app.admin_set_user_status('${b}', 'suspended', 'x')`, 'select * from app.admin_failures()']
    for (const c of calls) await expect(as(a, c, [], 'aal2')).rejects.toMatchObject({ code: 'AP404' })
    await sql('select app.grant_admin($1, true, $2)', [a, 'test'])
    for (const c of calls) await expect(as(a, c, [], 'aal1')).rejects.toMatchObject({ code: 'AP404' })
    expect((await as(a, calls[3]!, [], 'aal2')).rowCount).toBeGreaterThanOrEqual(0)
    await expect(as(a, `select app.admin_set_story_block('${ids[b]}', true, ' ')`, [], 'aal2')).rejects.toMatchObject({ code: 'AP400' })
    await sql('select app.grant_admin($1, false, $2)', [a, 'test'])
  })
})
test('the worker login cannot change stories or roles', async () => {
  await expect(worker.query(`update app.stories set title = 'x'`)).rejects.toThrow(/permission denied/)
  await expect(worker.query(`update app.profiles set role = 'admin'`)).rejects.toThrow(/permission denied/)
})
test('the browser keys of Supabase see nothing in the app schema', async () => {
  for (const role of ['anon', 'authenticated']) {
    const [r] = await sql<{ ok: boolean }>(`select has_schema_privilege('${role}', 'app', 'usage') as ok`)
    expect(r!.ok).toBe(false)
  }
})
