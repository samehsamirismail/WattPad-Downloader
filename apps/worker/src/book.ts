import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { db, sql } from '@app/core/db'
import { cleanChapter, plainText } from '@app/core/html'
import { getFile } from '@app/core/storage'
import type { Language } from '@app/shared/schemas'
import { ContentError } from './errors.ts'

export interface Book {
  id: string
  title: string
  author: string
  language: Language
  dir: 'ltr' | 'rtl'
  description: string
  cover: Buffer | null
  chapters: { id: string; title: string; html: string }[]
}

/** Reads the story and its chapters from one snapshot, so an edit during a conversion cannot mix versions. */
export async function loadBook(storyId: string): Promise<Book | null> {
  const found = await db().transaction().setIsolationLevel('repeatable read').execute(async (tx) => {
    const story = await tx.selectFrom('stories').selectAll().where('id', '=', storyId).executeTakeFirst()
    if (!story) return null
    const chapters = await tx.selectFrom('chapters').select(['id', 'title', 'html'])
      .where('story_id', '=', storyId).orderBy(sql`position`).execute()
    return { story, chapters }
  })
  if (!found) return null
  const { story, chapters } = found
  return {
    id: story.id, title: story.title, author: story.author_name, language: story.language as Language,
    dir: story.language === 'ar' ? 'rtl' : 'ltr', description: story.description,
    cover: story.cover_path ? await getFile(story.cover_path) : null,
    chapters: chapters.map((c) => {
      try {
        // Cleaned again, so a mistake elsewhere cannot carry markup into a file (SEC7).
        return { id: c.id, title: c.title, html: cleanChapter(c.html).html }
      } catch {
        throw new ContentError('CHAPTER_UNREADABLE', c.id)
      }
    }),
  }
}

export const escape = (s: string) => s
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\ufffe\uffff]/g, '')  
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Chapter text as it appears in both formats. The result is also valid XHTML. */
export const bookHtml = (html: string) => html
  .replaceAll('<p>', '<p dir="auto">').replaceAll('<h2>', '<h2 dir="auto">')
  .replaceAll('<hr>', '<p class="break" dir="ltr">* * *</p>').replaceAll('<br>', '<br/>')

export const words = (language: Language) =>
  language === 'ar' ? { contents: 'المحتويات', cover: 'الغلاف' } : { contents: 'Contents', cover: 'Cover' }

/** Shared by both formats (DESIGN 14): indented paragraphs, none after a heading or a scene break. */
export const BOOK_CSS = `
p { margin: 0; text-indent: 1.5em; text-align: start; orphans: 2; widows: 2; }
h1, h2 { font-weight: 600; text-align: start; line-height: 1.35; break-after: avoid; }
h1 { font-size: 1.6em; margin: 0 0 1.5em; }
h2 { font-size: 1.25em; margin: 1.5em 0 .75em; }
:lang(ar) h1, :lang(ar) h2, :lang(ar) strong { font-weight: 700; }
h1 + p, h2 + p, .break + p { text-indent: 0; }
p.break { text-indent: 0; text-align: center; margin: 1.5em 0; }
.title-page { text-align: center; }
.title-page h1, .title-page p { text-align: center; text-indent: 0; }
`

export interface FontFace { file: string; family: string; weight: number; style: 'normal' | 'italic'; range: string; data: Buffer }

const LATIN = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD'
const LATIN_EXT = 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF'
const ARABIC = 'U+0600-06FF,U+0750-077F,U+0870-088E,U+0890-0891,U+0897-08E1,U+08E3-08FF,U+200C-200E,U+2010-2011,U+204F,U+2E41,U+FB50-FDFF,U+FE70-FE74,U+FE76-FEFC'

const read = (pkg: string, file: string) =>
  readFileSync(fileURLToPath(import.meta.resolve(`@fontsource/${pkg}/files/${file}`)))

const cache = new Map<string, FontFace[]>()
/** The faces a book needs. Arabic is left out when the book has no Arabic letters. */
export function fontsFor(book: Book): FontFace[] {
  const text = [book.title, book.author, ...book.chapters.map((c) => c.title + c.html)]
  const arabic = book.language === 'ar' || text.some((t) => /[\u0600-\u06ff]/.test(t))
  const key = String(arabic)
  let faces = cache.get(key)
  if (!faces) {
    faces = (['normal', 'italic'] as const).flatMap((style) => [400, 600].flatMap((weight) =>
      [['latin', LATIN], ['latin-ext', LATIN_EXT]].map(([subset, range]) => {
        const file = `literata-${subset}-${weight}-${style}.woff2`
        return { file, family: 'Literata', weight, style, range: range!, data: read('literata', file) }
      })))
    if (arabic) {
      for (const weight of [400, 700]) {
        const file = `noto-naskh-arabic-arabic-${weight}-normal.woff2`
        faces.push({ file, family: 'Noto Naskh Arabic', weight, style: 'normal', range: ARABIC, data: read('noto-naskh-arabic', file) })
      }
    }
    cache.set(key, faces)
  }
  return faces
}

export const fontCss = (faces: FontFace[], url: (f: FontFace) => string) => faces.map((f) =>
  `@font-face { font-family: '${f.family}'; font-weight: ${f.weight}; font-style: ${f.style}; src: url(${url(f)}) format('woff2'); unicode-range: ${f.range}; }`,
).join('\n')

export const FONT_STACK = "'Literata', 'Noto Naskh Arabic', Georgia, serif"
export const textOf = (html: string) => plainText(html)
