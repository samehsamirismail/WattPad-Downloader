import { strToU8, zipSync, type Zippable } from 'fflate'
import { BOOK_CSS, bookHtml, escape, FONT_STACK, fontCss, fontsFor, words, type Book } from '../book.ts'

const page = (book: Book, title: string, body: string, attributes = '') => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${book.language}" xml:lang="${book.language}" dir="${book.dir}">
<head><title>${escape(title)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head>
<body${attributes}>${body}</body>
</html>`

/** Builds an EPUB 3 file from our own templates (ARCHITECTURE 11.2). */
export function makeEpub(book: Book, cover: Buffer, modified = new Date()): Uint8Array {
  const label = words(book.language)
  const fonts = fontsFor(book)
  const chapters = book.chapters.map((c, i) => ({ ...c, file: `chapter-${String(i + 1).padStart(3, '0')}` }))
  const list = chapters.map((c) => `<li dir="auto"><a href="${c.file}.xhtml">${escape(c.title)}</a></li>`).join('\n')

  const files: Record<string, string | Uint8Array> = {
    'META-INF/container.xml': `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles>
<rootfile full-path="book/package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`,
    'book/package.opf': `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id" xml:lang="${book.language}" dir="${book.dir}">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="id">urn:uuid:${book.id}</dc:identifier>
<dc:title>${escape(book.title)}</dc:title>
<dc:creator>${escape(book.author)}</dc:creator>
<dc:language>${book.language}</dc:language>
${book.description ? `<dc:description>${escape(book.description)}</dc:description>` : ''}
<meta property="dcterms:modified">${modified.toISOString().slice(0, 19)}Z</meta>
<meta name="cover" content="cover-image"/>
</metadata>
<manifest>
<item id="nav" href="contents.xhtml" media-type="application/xhtml+xml" properties="nav"/>
<item id="css" href="style.css" media-type="text/css"/>
<item id="cover-image" href="cover.jpg" media-type="image/jpeg" properties="cover-image"/>
<item id="cover" href="cover.xhtml" media-type="application/xhtml+xml"/>
<item id="title" href="title.xhtml" media-type="application/xhtml+xml"/>
${chapters.map((c) => `<item id="${c.file}" href="${c.file}.xhtml" media-type="application/xhtml+xml"/>`).join('\n')}
${fonts.map((f, i) => `<item id="font-${i}" href="fonts/${f.file}" media-type="font/woff2"/>`).join('\n')}
</manifest>
<spine page-progression-direction="${book.dir}">
<itemref idref="cover"/><itemref idref="title"/><itemref idref="nav"/>
${chapters.map((c) => `<itemref idref="${c.file}"/>`).join('')}
</spine>
</package>`,
    'book/style.css': `${fontCss(fonts, (f) => `fonts/${f.file}`)}
body { font-family: ${FONT_STACK}; }
${BOOK_CSS}
.cover { margin: 0; padding: 0; text-align: center; }
.cover img { max-width: 100%; max-height: 100vh; }
nav ol { list-style: none; margin: 0; padding: 0; }
nav li { margin: 0 0 .6em; }
.title-page h1 { margin-top: 30%; }`,
    'book/cover.jpg': cover,
    'book/cover.xhtml': page(book, label.cover, `<div><img src="cover.jpg" alt="${escape(label.cover)}"/></div>`, ' class="cover" epub:type="cover"'),
    'book/title.xhtml': page(book, book.title,
      `<section class="title-page" epub:type="titlepage"><h1 dir="auto">${escape(book.title)}</h1><p dir="auto">${escape(book.author)}</p></section>`),
    'book/contents.xhtml': page(book, label.contents,
      `<nav epub:type="toc" id="toc"><h1>${label.contents}</h1><ol>\n${list}\n</ol></nav>`),
    ...Object.fromEntries(chapters.map((c) => [`book/${c.file}.xhtml`, page(book, c.title,
      `<section epub:type="chapter"><h1 dir="auto">${escape(c.title)}</h1>\n${bookHtml(c.html)}</section>`)])),
    ...Object.fromEntries(fonts.map((f) => [`book/fonts/${f.file}`, f.data])),
  }

  // `mimetype` must come first and must not be compressed.
  const zip: Zippable = { mimetype: [strToU8('application/epub+zip'), { level: 0 }] }
  for (const [name, data] of Object.entries(files)) {
    zip[name] = typeof data === 'string' ? strToU8(data) : [data, { level: 0 }]
  }
  return zipSync(zip)
}
