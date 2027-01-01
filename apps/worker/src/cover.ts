import { BINDINGS, bindingOf } from '@app/shared/tokens'
import { escape, FONT_STACK, fontCss, fontsFor, type Book } from './book.ts'
import { withPage } from './pdf/browser.ts'

export const dataFonts = (book: Book) => fontCss(fontsFor(book), (f) => `data:font/woff2;base64,${f.data.toString('base64')}`)

/** The story's cloth with the title and author name centered on it (DESIGN 6.6 and 14). Sizes follow the cover's width. */
export const COVER_CSS = `
.cover { display: flex; flex-direction: column; justify-content: center;
  align-items: center; text-align: center; font-family: ${FONT_STACK}; overflow: hidden; }
.cover .t { font-size: var(--t); font-weight: 600; line-height: 1.35; max-width: 80%; overflow-wrap: anywhere; }
.cover .a { font-size: calc(var(--t) * .5); line-height: 1.6; margin-top: 1.6em; max-width: 80%; overflow-wrap: anywhere; }
.cover :lang(ar) .t { font-weight: 700; }
`
export const coverColors = (book: Book) => {
  const [cloth, lettering] = BINDINGS[bindingOf(book.id)]!
  return `background: ${cloth}; color: ${lettering};`
}
export const coverBody = (book: Book) =>
  `<div class="t" dir="auto">${escape(book.title)}</div><div class="a" dir="auto">${escape(book.author)}</div>`

/** Long titles get smaller letters. The result is a share of the cover's width. */
export const titleScale = (title: string) => {
  const n = Array.from(title).length
  return n <= 20 ? 0.11 : n <= 45 ? 0.085 : n <= 90 ? 0.065 : 0.048
}

export async function coverImage(book: Book, signal: AbortSignal): Promise<Buffer> {
  if (book.cover) return book.cover
  const html = `<!doctype html><html lang="${book.language}"><meta charset="utf-8"><style>${dataFonts(book)}${COVER_CSS}
    html, body { margin: 0; } .cover { width: 1600px; height: 2400px; --t: ${Math.round(1600 * titleScale(book.title))}px; ${coverColors(book)} }</style>
    <div class="cover">${coverBody(book)}</div></html>`
  return withPage(html, { width: 1600, height: 2400 }, signal, (page) => page.screenshot({ type: 'jpeg', quality: 88 }))
}
