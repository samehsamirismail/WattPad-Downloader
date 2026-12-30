import { execFile } from 'node:child_process'
import { mkdtempSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { createRequire } from 'node:module'
import { strFromU8, unzipSync } from 'fflate'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { afterAll, describe, expect, test } from 'vitest'
import type { Book } from '../../apps/worker/src/book.ts'
import { coverImage } from '../../apps/worker/src/cover.ts'
import { makeEpub } from '../../apps/worker/src/epub/make.ts'
import { closeBrowser } from '../../apps/worker/src/pdf/browser.ts'
import { makePdf } from '../../apps/worker/src/pdf/make.ts'
import { cleanChapter } from '../../packages/core/src/html.ts'
import { makeBook } from '../support/books.ts'

const signal = () => AbortSignal.timeout(50_000)
const out = mkdtempSync(join(tmpdir(), 'books-'))
afterAll(closeBrowser)

const require = createRequire(import.meta.url)
async function epubCheck(file: string): Promise<void> {
  const home = join(require.resolve('epubcheck-static/package.json'), '..')
  const find = (dir: string): string | undefined => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (e.name === 'epubcheck.jar') return join(dir, e.name)
      if (e.isDirectory()) { const hit = find(join(dir, e.name)); if (hit) return hit }
    }
  }
  try {
    await promisify(execFile)('java', ['-jar', find(home)!, '--failonwarnings', file])
  } catch (e) {
    throw new Error(String((e as { stderr: string }).stderr))
  }
}

const SET: [string, Book][] = [
  ['short English', makeBook('english', 1, 3)],
  ['long English', makeBook('english', 60, 80)],
  ['Arabic', makeBook('arabic', 6, 30)],
  ['mixed', makeBook('mixed', 6, 30)],
]

describe.concurrent.each(SET)('%s story', (name, book) => {
  test('EPUB passes EPUBCheck with no errors or warnings (US5)', async () => {
    const epub = makeEpub(book, await coverImage(book, signal()))
    const file = join(out, `${name}.epub`)
    writeFileSync(file, epub)
    await epubCheck(file)
    const opf = strFromU8(unzipSync(epub)['book/package.opf']!)
    expect(opf).toContain(`page-progression-direction="${book.dir}"`)
    // The type marker is the first entry and is stored without compression.
    expect(Buffer.from(epub.subarray(30, 58)).toString()).toBe('mimetypeapplication/epub+zip')
  })

  test('PDF has page numbers, clickable contents and bookmarks (US6)', async () => {
    const pdf = await makePdf(book, { format: 'pdf', page: 'A4', size: 'medium' }, signal())
    writeFileSync(join(out, `${name}.pdf`), pdf)
    const doc = await getDocument({ data: new Uint8Array(pdf), verbosity: 0 }).promise
    const text = async (n: number) =>
      (await (await doc.getPage(n)).getTextContent()).items.map((i) => ('str' in i ? i.str : '')).join(' ')
    const [, , width, height] = (await doc.getPage(3)).view
    expect(width! / 72 * 25.4).toBeCloseTo(210, 0)
    expect(height! / 72 * 25.4).toBeCloseTo(297, 0)
    expect(await text(2)).not.toMatch(/\b2\s*$/)
    expect(await text(3)).toMatch(/\b3\b/)
    const links = (await (await doc.getPage(3)).getAnnotations()).filter((a) => a.subtype === 'Link')
    expect(links.length).toBeGreaterThan(0)
    expect((await doc.getOutline()).length).toBeGreaterThanOrEqual(book.chapters.length)
  })
})

test.concurrent('A5 and text sizes change the page', async () => {
  const pages = async (page: 'A4' | 'A5', size: 'small' | 'large') =>
    (await getDocument({ data: new Uint8Array(await makePdf(SET[2]![1], { format: 'pdf', page, size }, signal())), verbosity: 0 }).promise).numPages
  expect(await pages('A5', 'large')).toBeGreaterThan(await pages('A4', 'small'))
})

test.concurrent('attack text stays text in both formats (SEC7)', async () => {
  const attack = '<script>document.title="x"</script><img src=x onerror=alert(1)><p>a<iframe src="file:///etc/passwd"></iframe></p><p onclick="x()">&lt;script&gt;alert(1)&lt;/script&gt; ]]&gt; b</p>'
  const book: Book = {
    ...makeBook('english', 1, 1), title: '"><script>alert(1)</script>', author: '</title><b>x',
    chapters: [{ id: 'x', title: '<img src=x onerror=alert(1)>', html: cleanChapter(attack).html }],
  }
  const epub = makeEpub(book, await coverImage(book, signal()))
  const file = join(out, 'attack.epub')
  writeFileSync(file, epub)
  await epubCheck(file)
  const pages = Object.entries(unzipSync(epub)).filter(([n]) => n.endsWith('.xhtml')).map(([, d]) => strFromU8(d)).join('')
  expect(pages).not.toMatch(/<script|<iframe|onerror="|onclick/)
  expect((await makePdf(book, { format: 'pdf', page: 'A4', size: 'medium' }, signal())).length).toBeGreaterThan(1000)
})
