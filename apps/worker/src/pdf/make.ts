import type { ConversionRequest } from '@app/shared/schemas'
import { BOOK_CSS, bookHtml, escape, FONT_STACK, words, type Book } from '../book.ts'
import { COVER_CSS, coverBody, coverColors, dataFonts, titleScale } from '../cover.ts'
import { withPage } from './browser.ts'

type PdfOptions = Extract<ConversionRequest, { format: 'pdf' }>

// DESIGN 14.
const POINTS = { ltr: { small: 10, medium: 11.5, large: 14, line: 1.5 }, rtl: { small: 11, medium: 13, large: 16, line: 1.75 } }
const PAGES = { A4: { width: 210, height: 297, margin: 25 }, A5: { width: 148, height: 210, margin: 18 } }

export function pdfHtml(book: Book, options: PdfOptions): string {
  const page = PAGES[options.page]
  const type = POINTS[book.dir]
  const cover = book.cover
    ? `<img alt="" src="data:image/jpeg;base64,${book.cover.toString('base64')}">` : coverBody(book)
  return `<!doctype html>
<html lang="${book.language}" dir="${book.dir}"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'">
<title>${escape(book.title)}</title>
<style>
${dataFonts(book)}
@page { size: ${page.width}mm ${page.height}mm; margin: ${page.margin}mm;
  @bottom-center { content: counter(page); font: 9pt ${FONT_STACK}; color: #4B566C; } }
@page bare { margin: 0; @bottom-center { content: none; } }
@page quiet { @bottom-center { content: none; } }
html { font-family: ${FONT_STACK}; font-size: ${type[options.size]}pt; line-height: ${type.line}; color: #000; }
body { margin: 0; overflow-wrap: anywhere; }
${BOOK_CSS}
${COVER_CSS}
.cover { page: bare; width: ${page.width}mm; height: ${page.height}mm; --t: ${(page.width * titleScale(book.title)).toFixed(1)}mm; ${coverColors(book)} }
.cover.image { background: #fff; }
.cover img { width: 100%; height: 100%; object-fit: contain; }
.title-page { page: quiet; break-before: page; padding-top: 30%; }
.title-page p { margin-top: 1em; }
.contents, .chapter { break-before: page; }
.contents ol { list-style: none; margin: 0; padding: 0; }
.contents li { margin: 0 0 .6em; }
.contents a { color: inherit; text-decoration: none; }
</style></head><body>
<div class="cover${book.cover ? ' image' : ''}">${cover}</div>
<section class="title-page"><h1 dir="auto">${escape(book.title)}</h1><p dir="auto">${escape(book.author)}</p></section>
<nav class="contents"><h1>${words(book.language).contents}</h1><ol>
${book.chapters.map((c, i) => `<li dir="auto"><a href="#c${i + 1}">${escape(c.title)}</a></li>`).join('\n')}
</ol></nav>
${book.chapters.map((c, i) => `<section class="chapter" id="c${i + 1}"><h1 dir="auto">${escape(c.title)}</h1>${bookHtml(c.html)}</section>`).join('\n')}
</body></html>`
}

export const makePdf = (book: Book, options: PdfOptions, signal: AbortSignal): Promise<Buffer> =>
  withPage(pdfHtml(book, options), { width: 1000, height: 1400 }, signal,
    (page) => page.pdf({ preferCSSPageSize: true, printBackground: true, outline: true, tagged: true }))
