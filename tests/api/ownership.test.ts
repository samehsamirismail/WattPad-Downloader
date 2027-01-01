import { readdirSync } from 'node:fs'
import { beforeAll, expect, test } from 'vitest'
import { finished, makeAdmin, sql, until, Visitor } from '../support/client.ts'

/** SEC5: every route with an ID, called by someone who does not own it. */
const body = {
  story: { title: 'taken over' }, chapter: { title: 'taken over', version: 1 }, order: { ids: [] as string[] },
  confirm: { chapters: [{ title: 'x', parts: [{ from: 0, to: 0 }] }] },
}
const ROUTES: [method: string, path: string, body?: unknown][] = [
  ['GET', '/stories/:story'], ['PATCH', '/stories/:story', body.story], ['DELETE', '/stories/:story'],
  ['PUT', '/stories/:story/rights', { choice: 'author' }], ['PUT', '/stories/:story/publication'], ['DELETE', '/stories/:story/publication'],
  ['GET', '/stories/:story/chapters'], ['POST', '/stories/:story/chapters', { title: 'x' }], ['PUT', '/stories/:story/chapters/order', body.order],
  ['GET', '/stories/:story/cover'], ['DELETE', '/stories/:story/cover'],
  ['GET', '/stories/:story/conversions'], ['POST', '/stories/:story/conversions', { format: 'epub' }],
  ['GET', '/chapters/:chapter'], ['PATCH', '/chapters/:chapter', body.chapter], ['DELETE', '/chapters/:chapter'],
  ['GET', '/imports/:import'], ['POST', '/imports/:import/confirm', body.confirm], ['DELETE', '/imports/:import'],
  ['GET', '/conversions/:conversion'], ['POST', '/conversions/:conversion/download-link'],
  ['DELETE', '/me/sessions/:session'], ['DELETE', '/me/methods/:method'],
]
const ADMIN: [string, string, unknown?][] = [
  ['GET', '/admin/reports'], ['GET', '/admin/reports/:story'], ['PATCH', '/admin/reports/:story', { status: 'closed', decision: 'x', storyId: null }],
  ['POST', '/admin/reports/:story/find-story', { q: 'zebra', reason: 'x' }], ['POST', '/admin/reports/:story/open-story', { reason: 'x' }],
  ['POST', '/admin/stories/:story/block', { reason: 'x' }], ['POST', '/admin/stories/:story/unblock', { reason: 'x' }],
  ['GET', '/admin/users?q=someone'], ['POST', '/admin/users/:story/status', { status: 'suspended', reason: 'x' }],
  ['GET', '/admin/activity'], ['GET', '/admin/failures'],
]

let owner: Visitor, stranger: Visitor
const ids: Record<string, string> = {}
const fill = (path: string) => path.replace(/:(\w+)/g, (_, k: string) => ids[k]!)
const state = async () => JSON.stringify([
  await owner.ok('GET', `/stories/${ids.story}`), await owner.ok('GET', `/chapters/${ids.chapter}`),
  await owner.ok('GET', `/stories/${ids.story}/conversions`), (await owner.ok('GET', '/me')).methods, (await owner.ok('GET', `/imports/${ids.import}`)).status,
])

beforeAll(async () => {
  ;[owner, stranger] = await Promise.all([new Visitor().signUp(), new Visitor().signUp()])
  ids.story = (await owner.story()).id
  ids.chapter = (await owner.chapter(ids.story)).id
  ids.import = (await owner.upload(ids.story, 'a.txt', 'Some zebrafish text')).body.id
  ids.conversion = (await owner.ok('POST', `/stories/${ids.story}/conversions`, { format: 'epub' })).id
  ids.session = (await owner.ok('GET', '/me/sessions')).items[0].id
  ids.method = (await owner.ok('GET', '/me')).methods[0].id
  await finished(owner, ids.conversion!)
  await until(() => owner.ok('GET', `/imports/${ids.import}`), (i) => i.status === 'ready')
})

test('the lists above name every route that has an ID', () => {
  const files = readdirSync('apps/web/app/api/v1', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('route.ts'))
  const shape = (p: string) => p.split('?')[0]!.replace(/:\w+/g, '[]')
  const listed = new Set([...ROUTES, ...ADMIN].map(([, p]) => shape(p)))
  const missing = files.map((f) => shape(`/${f.replace(/\\/g, '/').replace('/route.ts', '').replace(/\[\w+\]/g, '[]')}`))
    .filter((f) => (f.includes('[]') || f.startsWith('/admin')) && !listed.has(f))
  expect(missing.sort()).toEqual(['/downloads/[]', '/published/[]/cover', '/stories/[]/imports']) // these are tested on their own
})

test('a stranger gets "not found" on every one, and nothing changes', async () => {
  const before = await state()
  for (const [method, path, b] of ROUTES) {
    const res = await stranger.api(method, fill(path), b)
    expect([method, path, res.status]).toEqual([method, path, 404])
  }
  expect((await stranger.upload(ids.story!, 'a.txt', 'text')).status).toBe(404)
  expect(await state()).toBe(before)
})

test('a visitor without a session is asked to sign in', async () => {
  const nobody = new Visitor()
  for (const [method, path, b] of ROUTES) expect([path, (await nobody.api(method, fill(path), b)).status]).toEqual([path, 401])
})

test('an unknown ID gives the same answer as someone else\'s', async () => {
  const theirs = await stranger.api('GET', `/stories/${ids.story}`)
  for (const id of ['00000000-0000-4000-8000-000000000000', 'nonsense']) {
    const none = await stranger.api('GET', `/stories/${id}`)
    expect({ ...none.body.error, reference: '' }).toEqual({ ...theirs.body.error, reference: '' })
  }
})

test('admin routes answer "not found" to visitors, users and admins without the second factor', async () => {
  const halfway = await new Visitor().signUp()
  await sql('select app.grant_admin($1, true, $2)', [halfway.id, 'test'])
  for (const [method, path, b] of ADMIN) {
    for (const v of [new Visitor(), stranger]) expect([path, (await v.api(method, fill(path), b)).status]).toEqual([path, 404])
    expect([path, (await halfway.api(method, fill(path), b)).body.error.code]).toEqual([path, 'SECOND_FACTOR_REQUIRED'])
  }
  for (const page of ['/admin/reports', '/admin/users', '/admin/activity']) expect((await stranger.raw('GET', page)).status).toBe(404)
})

test('an admin works a report from start to end', async () => {
  const admin = await makeAdmin()
  const visitor = new Visitor()
  const { reference } = await visitor.ok('POST', '/reports', { name: 'Reporter', email: 'r@zebrafish.test', description: 'It is my zebrafish.', goodFaith: true })
  const report = (await admin.ok('GET', '/admin/reports?status=new')).items.find((r: { reference: string }) => r.reference === reference)
  // No story can be opened without a reason and a link to it.
  expect((await admin.api('POST', `/admin/reports/${report.id}/open-story`, { reason: 'check' })).status).toBe(404)
  const found = await admin.ok('POST', `/admin/reports/${report.id}/find-story`, { q: 'Zebra', reason: 'the report names it' })
  expect(found.items.length).toBeGreaterThan(0)
  await admin.ok('PATCH', `/admin/reports/${report.id}`, { status: 'reviewing', decision: '', storyId: ids.story })
  expect((await admin.api('POST', `/admin/reports/${report.id}/open-story`, { reason: '  ' })).status).toBe(400)
  const opened = await admin.ok('POST', `/admin/reports/${report.id}/open-story`, { reason: 'check the claim' })
  expect(opened.chapters[0].html).toContain('zebrafish')

  await admin.ok('POST', `/admin/stories/${ids.story}/block`, { reason: 'Copied from another author.' })
  expect((await owner.ok('GET', `/stories/${ids.story}`)).blockedReason).toBe('Copied from another author.')
  expect((await owner.api('POST', `/stories/${ids.story}/conversions`, { format: 'epub' })).body.error.code).toBe('STORY_BLOCKED')
  expect((await owner.api('POST', `/conversions/${ids.conversion}/download-link`)).body.error.code).toBe('STORY_BLOCKED')
  await admin.ok('POST', `/admin/stories/${ids.story}/unblock`, { reason: 'Settled.' })
  expect((await admin.api('PATCH', `/admin/reports/${report.id}`, { status: 'closed', decision: '', storyId: ids.story })).status).toBe(400)
  await admin.ok('PATCH', `/admin/reports/${report.id}`, { status: 'closed', decision: 'Settled between the authors.', storyId: ids.story })
  expect((await admin.api('POST', `/admin/reports/${report.id}/open-story`, { reason: 'curious' })).status).toBe(404)

  const [user] = (await admin.ok('GET', `/admin/users?q=${encodeURIComponent(owner.email)}`)).items
  expect(user.id).toBe(owner.id)
  await admin.ok('POST', `/admin/users/${owner.id}/status`, { status: 'suspended', reason: 'test' })
  expect((await owner.api('GET', '/stories')).body.error.code).toBe('ACCOUNT_SUSPENDED')
  expect((await owner.api('GET', '/me/export')).status).toBe(200)
  await admin.ok('POST', `/admin/users/${owner.id}/status`, { status: 'active', reason: 'test over' })
  expect((await owner.api('GET', '/stories')).status).toBe(200)

  const actions = (await admin.ok('GET', '/admin/activity')).items.filter((a: { adminId: string }) => a.adminId === admin.id).map((a: { action: string }) => a.action)
  for (const a of ['find_story', 'open_story']) expect(actions).toContain(a)
  expect(actions.length).toBeGreaterThanOrEqual(7)
  // Thirty minutes without activity ends admin access.
  await sql("update app.sessions set admin_active_at = now() - interval '31 minutes' where user_id = $1", [admin.id])
  expect((await admin.api('GET', '/admin/reports')).body.error.code).toBe('SECOND_FACTOR_REQUIRED')
})

test('five reports a day from one address are the limit', async () => {
  const v = new Visitor()
  const send = () => v.api('POST', '/reports', { name: 'R', email: 'r@zebrafish.test', description: 'x', goodFaith: true })
  const all = []
  for (let i = 0; i < 6; i++) all.push((await send()).status)
  expect(all).toEqual([201, 201, 201, 201, 201, 429])
})
