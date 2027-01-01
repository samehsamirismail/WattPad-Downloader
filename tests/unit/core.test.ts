import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { sameText as sameDraft } from '../../apps/web/lib/drafts.ts'
import { proposeChapters } from '../../apps/worker/src/import/split.ts'
import { safeFileName } from '../../packages/core/src/conversions.ts'
import { decrypt, encrypt, sameText } from '../../packages/core/src/crypto.ts'
import { envSchemas, parseEnv } from '../../packages/core/src/env.ts'
import { cleanChapter, countWords, toBlocks } from '../../packages/core/src/html.ts'
import { errorText } from '../../packages/shared/src/errors.ts'
import { pasteSceneBreaks } from '../../packages/shared/src/editor.ts'
import { tokensToCss } from '../../packages/shared/src/tokens.ts'

describe('cleaning chapter text (FR13, SEC7)', () => {
  const clean = (h: string) => cleanChapter(h).html
  test.each([
    ['<p>a <b>b</b> <i>c</i></p>', '<p>a <strong>b</strong> <em>c</em></p>'],
    ['<h1>x</h1><h4>y</h4>', '<h2>x</h2><h2>y</h2>'],
    ['<div>one<div>two</div>three</div>', '<p>one</p><p>two</p><p>three</p>'],
    ['<p>* * *</p><p>#</p>', '<hr><p>#</p>'],
    ['<p style="color:red" class="x" onclick="y()">z</p>', '<p>z</p>'],
    ['<span style="font-weight:700">b</span>', '<p><strong>b</strong></p>'],
    ['<b style="font-weight:normal"><p>docs</p></b>', '<p>docs</p>'],
    ['<p><i>a<b>b</i>c</b></p>', '<p><em>a</em><strong><em>b</em></strong>c</p>'],
    ['<script>x</script><style>y</style><svg><text>z</text></svg><p>ok</p>', '<p>ok</p>'],
    ['&lt;script&gt;x&lt;/script&gt;', '<p>&lt;script&gt;x&lt;/script&gt;</p>'],
    ['<p>a\u0000b\u0007</p>', '<p>ab</p>'],
    ['<p> </p><p><br></p>', ''],
    ['<a href="javascript:x">l</a><math><mi//xlink:href="data:x,<script>1</script>">', '<p>l</p>'],
  ])('%s', (dirty, expected) => { expect(clean(dirty)).toBe(expected) })
  test('line breaks do not double', () => { expect(clean('<p>a<br>b</p><hr>')).toBe('<p>a<br>b</p><hr>') })
  test('cleaning twice changes nothing', () => {
    const once = clean('<h3>A</h3><p>x <b><i>y</i></b><br>z</p><hr><p>قال: <i>نعم</i></p>')
    expect(clean(once)).toBe(once)
  })
  test('images are counted', () => { expect(cleanChapter('<p>a<img src=x></p><img>').removedImages).toBe(2) })
  test('words are counted in both languages', () => {
    expect(countWords("don't stop 3 times")).toBe(4)
    expect(countWords('ذهبَ الولدُ إلى المدرسة')).toBe(4)
  })
  test('scene breaks are found while pasting', () => {
    expect(pasteSceneBreaks('<p>a</p><p class="x"><span>***</span></p>')).toBe('<p>a</p><hr>')
    expect(pasteSceneBreaks('<p>** bold **</p>')).toBe('<p>** bold **</p>')
  })
})

describe('splitting a document into chapters (FR15)', () => {
  const titles = (html: string, language: 'en' | 'ar' = 'en') => proposeChapters(toBlocks(html).blocks, language).map((c) => c.title)
  test('by heading level, below a single title', () =>
    expect(titles('<h1>Book</h1><h2>A</h2><p>x</p><h2>B</h2><p>y</p>')).toEqual(['A', 'B']))
  test('by lines that name a chapter', () => expect(titles('<p>Chapter 1</p><p>x</p><p>Chapter Two: Rain</p><p>y</p><p>Epilogue</p><p>z</p>')).toEqual(['Chapter 1', 'Chapter Two: Rain', 'Epilogue']))
  test('in Arabic', () => expect(titles('<p>الفصل الأول</p><p>س</p><p>الفصل الثاني</p><p>ص</p>', 'ar')).toEqual(['الفصل الأول', 'الفصل الثاني']))
  test('not by a sentence that starts with the word', () => expect(titles('<p>Part of me wanted to stay.</p><p>Chapter one was the longest, he said, and nobody ever finished reading the whole of it in one go.</p>')).toEqual(['Chapter 1']))
  test('text before the first heading is kept', () => expect(titles('<p>Hello</p><h1>A</h1><p>x</p><h1>B</h1><p>y</p>')).toEqual(['Opening', 'A', 'B']))
})

describe('file names (FR30)', () => {
  test.each([['a/b\\c:d*e?"<>|', 'a b c d e'], ['../../etc/passwd', 'etc passwd'], ['  ...  ', 'story'], ['CON', 'story'], ['حارسة البحر', 'حارسة البحر'], ['a\u202egnp.exe', 'a gnp.exe'], ['x'.repeat(300), 'x'.repeat(100)]])('%s', (a, b) => { expect(safeFileName(a)).toBe(b) })
})

describe('environment variables (SEC2)', () => {
  const good = {
    APP_ENV: 'production', APP_ORIGIN: 'https://app.example', DATABASE_URL: 'postgres://x', DATABASE_CA_CERT: 'x', SUPABASE_URL: 'https://x.example', SUPABASE_SECRET_KEY: 'k',
    TOKEN_ENCRYPTION_KEY: 'a'.repeat(64), LINK_SIGNING_KEY: 'b'.repeat(64), HASH_KEY: 'c'.repeat(64), OWNER_ALERT_EMAIL: 'o@x.example', CONTACT_EMAIL: 'c@x.example',
    RESEND_API_KEY: 'r', MAIL_FROM: 'm@x.example', CLIENT_IP_HEADER: 'cf-connecting-ip',
  }
  test('a full set passes with SMS off', () => { expect(parseEnv(envSchemas.Web, good).SMS_PROVIDER).toBe('off') })
  test.each(Object.keys(good))('without %s it refuses to start and names it', (name) => {
    expect(() => parseEnv(envSchemas.Web, { ...good, [name]: '' })).toThrow(name)
  })
  test('staging runs without a mail service, but not with half of one', () => {
    const staging = { ...good, APP_ENV: 'staging', RESEND_API_KEY: '', MAIL_FROM: '' }
    expect(parseEnv(envSchemas.Web, staging).APP_ENV).toBe('staging')
    expect(() => parseEnv(envSchemas.Web, { ...staging, RESEND_API_KEY: 'r' })).toThrow('MAIL_FROM')
  })
  test('the message never shows a value', () => {
    try { parseEnv(envSchemas.Web, { ...good, HASH_KEY: 'secret-but-wrong' }); expect.unreachable() } catch (e) { expect(String(e)).not.toContain('secret-but-wrong') }
  })
  test('the test sender is refused in production', () => { expect(() => parseEnv(envSchemas.Web, { ...good, SMS_PROVIDER: 'test', SMS_HOOK_SECRET: 'v1,whsec_eA==' })).toThrow('SMS_PROVIDER') })
})

test('encryption opens with its key only, and never repeats', () => {
  const key = 'a'.repeat(64)
  expect(decrypt(key, encrypt(key, 'token'))).toBe('token')
  expect(encrypt(key, 'token')).not.toBe(encrypt(key, 'token'))
  expect(() => decrypt('b'.repeat(64), encrypt(key, 'token'))).toThrow()
  expect(sameText('a', 'ab')).toBe(false)
})
test('limits say how long to wait', () => {
  expect(errorText('CODE_LOCKED', new Date(Date.now() + 11.5 * 60_000))).toBe('Too many attempts. Send a new code in 12 minutes.')
})
test('tokens.css matches the design tokens. Run `pnpm tokens` after a change', () => {
  expect(readFileSync('apps/web/app/tokens.css', 'utf8')).toContain(tokensToCss().trim())
})
test('every API route goes through a guard, and every admin route through the admin guard', () => {
  const root = 'apps/web/app/api/v1'
  for (const file of readdirSync(root, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('route.ts'))) {
    const code = readFileSync(`${root}/${file}`, 'utf8')
    for (const [, method, rest] of code.matchAll(/export (?:const|async function) (GET|POST|PUT|PATCH|DELETE)\b(.*)/g)) {
      expect(`${file} ${method} ${rest}`).toMatch(file.startsWith('admin') ? / = adminRoute\(/ : / = (public|user)Route\(/)
    }
  }
})

test('a draft equals the saved chapter when only the cleaning of the server sets them apart', () => {
  const typed = '<p>One <em>two</em> </p><p></p><h2> Three</h2>'
  const draft = { title: 'A', html: typed }
  expect(sameDraft(draft, { title: 'A', html: cleanChapter(typed).html })).toBe(true)
  expect(sameDraft({ title: 'A', html: '<p dir="auto">One two. </p>' }, { title: 'A', html: '<p>One two.</p>' })).toBe(true)
  expect(sameDraft(draft, { title: 'B', html: cleanChapter(typed).html })).toBe(false)
  expect(sameDraft(draft, { title: 'A', html: '<p>One two</p><h2>Three</h2>' })).toBe(false)
})
