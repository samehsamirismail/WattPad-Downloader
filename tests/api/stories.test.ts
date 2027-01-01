import { strToU8, unzipSync, zipSync } from 'fflate'
import { describe, expect, test } from 'vitest'
import { count } from '../../packages/core/src/limits.ts'
import { fileForm, finished, ORIGIN, read, sql, until, Visitor } from '../support/client.ts'

const ATTACK = `<img src=x onerror=alert(1)><script>alert(1)</script>'); drop table app.stories; --`
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')

describe.concurrent('stories and chapters', () => {
  test('attack text in every field is stored as text or removed', async () => {
    const v = await new Visitor().signUp()
    const s = await v.story({ title: ATTACK, authorName: ATTACK, description: ATTACK })
    expect(s.title).toBe(ATTACK)
    const c = await v.chapter(s.id, ATTACK, `<p onclick="x()">Hi ${ATTACK}</p><h1>Big</h1><iframe src="https://evil.example"></iframe><a href="javascript:x">link</a>`)
    expect(c.html).toBe(`<p>Hi '); drop table app.stories; --</p><h2>Big</h2><p>link</p>`)
    expect(c.removedImages).toBe(1)
    const page = await (await v.raw('GET', `/stories/${s.id}/details`)).text()
    expect(page).not.toContain('<script>alert')
    expect(page).not.toContain('<img src=x')
  })

  test('the library searches, sorts and pages', async () => {
    const v = await new Visitor().signUp()
    const stories = []
    for (let i = 0; i < 52; i++) stories.push(await v.story({ title: i === 7 ? '100% قصة_x' : `Zebrafish ${i}` }))
    const first = await v.ok('GET', '/stories')
    expect(first.total).toBe(52)
    expect(first.items[0].id).toBe(stories[51]!.id)
    const rest = await v.ok('GET', `/stories?cursor=${encodeURIComponent(first.nextCursor)}`)
    expect(first.items.length + rest.items.length).toBe(52)
    expect((await v.ok('GET', `/stories?q=${encodeURIComponent('% قصة_')}`)).items).toHaveLength(1)
    expect((await v.ok('GET', '/stories?q=zebraFISH')).total).toBe(51)
  })

  test('publishing needs the author and some text, and shows a copy', async () => {
    const v = await new Visitor().signUp(), visitor = new Visitor()
    const s = await v.story({ rights: 'permission' })
    const publish = () => v.api('PUT', `/stories/${s.id}/publication`)
    expect((await publish()).body.error.code).toBe('RIGHTS_REQUIRED')
    await v.ok('PUT', `/stories/${s.id}/rights`, { choice: 'author' })
    await v.chapter(s.id, 'Empty', '')
    expect((await publish()).body.error.code).toBe('NOTHING_TO_PUBLISH')
    const c = await v.chapter(s.id, 'Full', `<p>Zebrafish ${ATTACK}</p>`)
    expect((await v.upload(s.id, 'a.txt', 'x')).status).toBe(202)
    expect((await publish()).body).toMatchObject({ unpublishedChanges: false, rightsLocked: true })
    // The answer about the writer can't change while the story is public.
    expect((await v.ok('PUT', `/stories/${s.id}/rights`, { choice: 'permission' })).rights.choice).toBe('author')
    const page = await (await visitor.raw('GET', `/read/${s.id}/${c.id}`)).text()
    expect(page).toContain('Zebrafish')
    expect(page).not.toContain('<script>alert')
    expect(page).not.toContain(v.email)
    expect(page).not.toContain(v.id)

    await v.ok('PATCH', `/chapters/${c.id}`, { title: 'Renamed', version: c.version })
    expect((await v.ok('GET', `/stories/${s.id}`)).unpublishedChanges).toBe(true)
    expect(await (await visitor.raw('GET', `/read/${s.id}`)).text()).not.toContain('Renamed')

    const cover = `/published/${s.id}/cover`
    expect((await visitor.api('GET', cover)).status).toBe(404)
    await v.api('PUT', `/stories/${s.id}/cover`, fileForm('c.png', png))
    expect((await visitor.api('GET', cover)).status).toBe(200)
    await v.ok('DELETE', `/stories/${s.id}/publication`)
    expect((await visitor.api('GET', cover)).status).toBe(404)
    expect((await visitor.raw('GET', `/read/${s.id}`)).status).toBe(404)
  })

  test('chapters keep their order through moves and deletes', async () => {
    const v = await new Visitor().signUp(), s = await v.story()
    const [a, b, c] = [await v.chapter(s.id, 'A'), await v.chapter(s.id, 'B'), await v.chapter(s.id, 'C')]
    const moved = await v.ok('PUT', `/stories/${s.id}/chapters/order`, { ids: [c.id, a.id, b.id] })
    expect(moved.items.map((x: { title: string; position: number }) => x.title + x.position)).toEqual(['C1', 'A2', 'B3'])
    expect((await v.api('PUT', `/stories/${s.id}/chapters/order`, { ids: [a.id, b.id] })).status).toBe(400)
    await v.ok('DELETE', `/chapters/${c.id}`)
    expect((await v.ok('GET', `/stories/${s.id}/chapters`)).items.map((x: { title: string; position: number }) => x.title + x.position)).toEqual(['A1', 'B2'])
  })

  test('two devices editing one chapter get a conflict with both texts (FR17)', async () => {
    const v = await new Visitor().signUp(), s = await v.story(), c = await v.chapter(s.id)
    await v.ok('PATCH', `/chapters/${c.id}`, { html: '<p>first</p>', version: c.version })
    const late = await v.api('PATCH', `/chapters/${c.id}`, { html: '<p>second</p>', version: c.version })
    expect(late.status).toBe(409)
    expect(late.body.error.details.html).toBe('<p>first</p>')
    await v.ok('PATCH', `/chapters/${c.id}`, { html: '<p>second</p>', version: late.body.error.details.version })
  })

  test('a story holds at most 200 chapters', async () => {
    const v = await new Visitor().signUp(), s = await v.story()
    await sql(`insert into app.chapters (story_id, owner_id, position, title, html, word_count) select $1, $2, n, 'c', '', 0 from generate_series(1, 200) n`, [s.id, v.id])
    expect((await v.api('POST', `/stories/${s.id}/chapters`, { title: 'one too many' })).body.error.code).toBe('CHAPTER_LIMIT_REACHED')
  })
  test('a story holds at most 500,000 words', async () => {
    const v = await new Visitor().signUp(), s = await v.story(), c = await v.chapter(s.id)
    await sql('update app.chapters set word_count = 499999 where id = $1', [c.id])
    expect((await v.api('POST', `/stories/${s.id}/chapters`, { title: 'x', html: '<p>two words</p>' })).body.error.code).toBe('WORD_LIMIT_REACHED')
  })

  test('covers are re-encoded, private and checked by content', async () => {
    const v = await new Visitor().signUp(), s = await v.story()
    const good = await v.api('PUT', `/stories/${s.id}/cover`, fileForm('c.png', png))
    expect(good.body.coverVersion).toBeTruthy()
    const image = await v.raw('GET', `/api/v1/stories/${s.id}/cover`)
    expect(image.headers.get('content-type')).toBe('image/jpeg')
    expect((await v.api('PUT', `/stories/${s.id}/cover`, fileForm('c.png', '<svg onload="x()"/>'))).status).toBe(422)
    expect((await v.api('PUT', `/stories/${s.id}/cover`, fileForm('c.png', new Uint8Array(5 * 1024 * 1024 + 1)))).status).toBe(413)
    await v.ok('DELETE', `/stories/${s.id}/cover`)
    expect((await v.api('GET', `/stories/${s.id}/cover`)).status).toBe(404)
  })
})

const docx = (body: string, extra: Record<string, Uint8Array> = {}) => zipSync({
  '[Content_Types].xml': strToU8('<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),
  '_rels/.rels': strToU8('<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),
  'word/document.xml': strToU8(`<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}</w:body></w:document>`),
  ...extra,
})
const p = (t: string) => `<w:p><w:r><w:t>${t}</w:t></w:r></w:p>`

describe.concurrent('uploads', () => {
  test('a text file with chapter lines is split, reviewed and added', async () => {
    const v = await new Visitor().signUp(), s = await v.story({ language: 'ar' })
    const started = await v.upload(s.id, 'story.txt', 'الفصل الأول\nنص أول\n\nالفصل الثاني\nنص ثان\nمزيد من النص')
    expect(started.status).toBe(202)
    const view = await read(v, started.body.id)
    expect(view.proposal!.chapters.map((c) => c.title)).toEqual(['الفصل الأول', 'الفصل الثاني'])
    const chapters = view.proposal!.chapters.map((c) => ({ title: c.title, parts: [{ from: c.from, to: c.to }] }))
    expect(await v.ok('POST', `/imports/${view.id}/confirm`, { chapters })).toEqual({ added: 2 })
    expect((await v.api('POST', `/imports/${view.id}/confirm`, { chapters })).status).toBe(404)
    expect((await v.ok('GET', `/stories/${s.id}/chapters`)).items.map((c: { title: string }) => c.title)).toEqual(['الفصل الأول', 'الفصل الثاني'])
  })
  test('a Word file is read', async () => {
    const v = await new Visitor().signUp(), s = await v.story()
    const view = await read(v, (await v.upload(s.id, 'a.docx', docx(p('Chapter 1') + p('Hello') + p('Chapter 2') + p('World')))).body.id)
    expect(view.proposal!.chapters.map((c) => c.title)).toEqual(['Chapter 1', 'Chapter 2'])
  })
  test('the kind of file is decided by its content', async () => {
    const v = await new Visitor().signUp(), s = await v.story()
    const codes = await Promise.all([
      v.upload(s.id, 'a.txt', png), v.upload(s.id, 'a.docx', 'just text'), v.upload(s.id, 'a.pdf', '%PDF-1.7'),
      v.upload(s.id, 'a.docx', zipSync({ 'x.txt': strToU8('no document') })),
      v.upload(s.id, 'a.docx', docx(p('x'), { 'word/vbaProject.bin': strToU8('macro') })),
      v.upload(s.id, 'big.txt', new Uint8Array(10 * 1024 * 1024 + 1).fill(65)),
    ])
    const results = await Promise.all(codes.map(async (r) => (r.status === 202 ? (await read(v, r.body.id)).status : r.status)))
    expect(results.slice(0, 5).every((r) => r === 415 || r === 422 || r === 'failed')).toBe(true)
    expect(results[5]).toBe(413)
  })
  test('an archive bomb fails without stopping other work', async () => {
    const v = await new Visitor().signUp(), s = await v.story()
    const bomb = docx(p('x'), { 'word/big.xml': new Uint8Array(200 * 1024 * 1024) })
    expect(bomb.length).toBeLessThan(10 * 1024 * 1024)
    const started = await v.upload(s.id, 'bomb.docx', bomb)
    const other = await v.upload(s.id, 'fine.txt', 'Some text')
    if (started.status === 202) expect((await read(v, started.body.id)).status).toBe('failed')
    else expect([415, 422]).toContain(started.status)
    expect((await read(v, other.body.id)).status).toBe('ready')
  })
  test('an empty document is refused as having no text', async () => {
    const v = await new Visitor().signUp(), s = await v.story()
    const view = await read(v, (await v.upload(s.id, 'a.docx', docx('<w:p/>'))).body.id)
    expect(view.errorCode).toBe('NO_TEXT_FOUND')
  })
  test('uploads stop at 30 an hour', async () => {
    const v = await new Visitor().signUp(), s = await v.story()
    for (let i = 0; i < 30; i++) await count('upload', v.id)
    expect((await v.upload(s.id, 'a.txt', 'text')).status).toBe(429)
  })
})

describe.concurrent('conversion and download', () => {
  test('needs rights and a chapter, makes one job for two taps, and downloads', async () => {
    const v = await new Visitor().signUp(), s = await v.story({ title: 'قصة: "one"/two', rights: null })
    const convert = (body: object = { format: 'epub' }) => v.api('POST', `/stories/${s.id}/conversions`, body)
    expect((await convert()).body.error.code).toBe('RIGHTS_REQUIRED')
    await v.ok('PUT', `/stories/${s.id}/rights`, { choice: 'permission' })
    expect((await convert()).body.error.code).toBe('NO_CHAPTERS')
    await v.chapter(s.id)
    const [a, b] = await Promise.all([convert(), convert()])
    expect(a.body.id).toBe(b.body.id)
    const pdf = await convert({ format: 'pdf', page: 'A5', size: 'large' })
    const files = await Promise.all([finished(v, a.body.id), finished(v, pdf.body.id)])
    expect(files.map((f) => f.status)).toEqual(['ready', 'ready'])
    expect((await v.ok('GET', `/stories/${s.id}`)).rightsLocked).toBe(true)

    const { url } = await v.ok('POST', `/conversions/${a.body.id}/download-link`)
    const file = await v.raw('GET', url)
    expect(file.headers.get('content-disposition')).toContain(`filename*=UTF-8''${encodeURIComponent('قصة one two.epub')}`)
    expect(Object.keys(unzipSync(new Uint8Array(await file.arrayBuffer())))[0]).toBe('mimetype')
    // The link is for its owner only, and cannot be changed.
    expect((await (await new Visitor().signUp()).raw('GET', url)).status).toBe(404)
    expect((await new Visitor().raw('GET', url)).status).toBe(401)
    expect((await v.raw('GET', url.slice(0, -2) + 'xx')).status).toBe(404)

    await sql("update app.jobs set expires_at = now() - interval '1 minute' where id = $1", [a.body.id])
    expect((await v.api('POST', `/conversions/${a.body.id}/download-link`)).body.error.code).toBe('FILE_EXPIRED')
    expect((await v.ok('GET', `/conversions/${a.body.id}`)).status).toBe('expired')
  })
  test('the limit of 10 files an hour is stated with its time', async () => {
    const v = await new Visitor().signUp(), s = await v.story()
    await v.chapter(s.id)
    for (let i = 0; i < 10; i++) await count('convertHour', v.id)
    const res = await v.api('POST', `/stories/${s.id}/conversions`, { format: 'epub' })
    expect(res.status).toBe(429)
    expect(res.body.error.details).toEqual({ limit: 10, window: 'hour' })
    expect(res.body.error.retryAt).toBeTruthy()
  })
  test('deleting a story removes its files from storage', async () => {
    const v = await new Visitor().signUp(), s = await v.story()
    await v.chapter(s.id)
    await finished(v, (await v.ok('POST', `/stories/${s.id}/conversions`, { format: 'epub' })).id)
    const stored = () => sql(`select name from storage.objects where bucket_id = 'private' and name like '%' || $1 || '%'`, [s.id])
    expect((await stored()).length).toBeGreaterThan(0)
    await v.ok('DELETE', `/stories/${s.id}`)
    await until(stored, (r) => r.length === 0)
  })
})

describe.concurrent('account data', () => {
  test('a data copy holds the account and its stories', async () => {
    const v = await new Visitor().signUp(), s = await v.story()
    await v.chapter(s.id)
    await v.ok('POST', '/me/export')
    await until(() => v.ok('GET', '/me/export'), (e) => e.status === 'ready')
    const { url } = await v.ok('POST', '/me/export/download-link')
    const files = unzipSync(new Uint8Array(await (await v.raw('GET', url)).arrayBuffer()))
    const all = Object.values(files).map((f) => Buffer.from(f).toString('utf8')).join('\n')
    expect(all).toContain(v.email)
    expect(all).toContain('The zebrafish swam.')
  })
  test('deleting an account ends access at once and removes every row and file', async () => {
    const v = await new Visitor().signUp(), s = await v.story()
    await v.chapter(s.id)
    await v.api('PUT', `/stories/${s.id}/cover`, fileForm('c.png', png))
    await v.ok('POST', '/me/delete')
    expect((await v.api('GET', '/me')).status).toBe(401)
    await until(() => sql('select 1 from auth.users where id = $1', [v.id]), (r) => r.length === 0)
    for (const [table, column] of [['profiles', 'user_id'], ['stories', 'owner_id'], ['chapters', 'owner_id'], ['sessions', 'user_id'], ['sign_in_methods', 'user_id'], ['consents', 'user_id']]) {
      expect(await sql(`select 1 from app.${table} where ${column} = $1`, [v.id])).toHaveLength(0)
    }
    expect(await sql(`select 1 from storage.objects where name like '%' || $1 || '%'`, [v.id])).toHaveLength(0)
    expect(await sql('select 1 from app.deleted_users where user_id = $1', [v.id])).toHaveLength(1)
  })
})

test('every page has the security headers and a fresh nonce', async () => {
  const [a, b] = await Promise.all(['/', '/sign-in'].map((x) => fetch(ORIGIN + x)))
  const csp = a!.headers.get('content-security-policy')!
  expect(csp).not.toMatch(/script-src[^;]*unsafe-inline/)
  expect(csp).toContain("frame-ancestors 'none'")
  expect(csp).not.toBe(b!.headers.get('content-security-policy'))
  expect(a!.headers.get('strict-transport-security')).toContain('max-age')
  expect(a!.headers.get('x-content-type-options')).toBe('nosniff')
  expect(a!.headers.get('referrer-policy')).toBeTruthy()
  expect(a!.headers.get('x-powered-by')).toBeNull()
})
