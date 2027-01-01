import { Parser } from 'htmlparser2'
import sanitizeHtml from 'sanitize-html'

/** One paragraph, heading or scene break. `level` is the heading level in an uploaded file, 0 otherwise. */
export interface Block { tag: 'p' | 'h2' | 'hr'; html: string; level: number }

const SCENE_BREAK = /^(?:[*#~•⁂_-]\s*){3,}$/u
const BLOCK_TAGS = new Set([
  'p', 'div', 'section', 'article', 'main', 'header', 'footer', 'blockquote', 'pre', 'ul', 'ol', 'li', 'dl', 'dt', 'dd',
  'table', 'thead', 'tbody', 'tr', 'td', 'th', 'figure', 'figcaption', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
])

export const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
/** Characters that Postgres or XML refuse. */
const printable = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\ufffe\uffff]/g, '')  

/** Google Docs and Word mark bold and italic with styles, so turn those into tags before cleaning. */
function styledSpan(tag: string, attribs: Record<string, string>): sanitizeHtml.Tag {
  const style = attribs.style ?? ''
  const normal = /font-weight\s*:\s*(normal|400)/i.test(style)
  const bold = /font-weight\s*:\s*(bold|[6-9]00)/i.test(style)
  const italic = /font-style\s*:\s*italic/i.test(style)
  if (tag === 'b') return { tagName: normal ? 'span' : 'strong', attribs: {} }
  return { tagName: bold ? 'strong' : italic ? 'em' : 'span', attribs: {} }
}

/** Cleans any HTML into a flat list of blocks with only the formatting in FR13. */
export function toBlocks(dirty: string): { blocks: Block[]; removedImages: number } {
  let removedImages = 0
  const safe = sanitizeHtml(printable(dirty), {
    allowedTags: [...BLOCK_TAGS, 'strong', 'em', 'br', 'hr', 'span'],
    allowedAttributes: {},
    nonTextTags: ['script', 'style', 'textarea', 'option', 'noscript', 'title', 'head', 'template', 'iframe', 'svg', 'math'],
    transformTags: {
      b: styledSpan, span: styledSpan, i: 'em', cite: 'em',
      img: () => { removedImages++; return { tagName: 'img', attribs: {} } },
    },
  })

  const blocks: Block[] = []
  let level = 0
  let html = ''
  let plain = ''
  const open = { strong: 0, em: 0 }
  const opening = () => (open.strong ? '<strong>' : '') + (open.em ? '<em>' : '')
  const closing = () => (open.em ? '</em>' : '') + (open.strong ? '</strong>' : '')
  const flush = () => {
    const text = plain.trim()
    if (SCENE_BREAK.test(text)) blocks.push({ tag: 'hr', html: '', level: 0 })
    else if (text) {
      const inner = (html + closing())
        .replace(/<strong><\/strong>|<em><\/em>/g, '')
        .replace(/^(?:\s|<br>)+|(?:\s|<br>)+$/g, '')
      blocks.push({ tag: level ? 'h2' : 'p', html: inner, level })
    }
    html = opening()
    plain = ''
  }
  // Formatting is rebuilt in one fixed order, so the result is always well nested.
  const mark = (tag: 'strong' | 'em', change: 1 | -1) => {
    const before = open[tag] > 0
    if (before === open[tag] + change > 0) { open[tag] += change; return }
    html += closing()
    open[tag] += change
    html += opening()
  }
  const parser = new Parser({
    onopentag(tag) {
      if (tag === 'strong' || tag === 'em') mark(tag, 1)
      else if (tag === 'br') { html += '<br>'; plain += '\n' }
      else if (tag === 'hr') { flush(); blocks.push({ tag: 'hr', html: '', level: 0 }) }
      else if (BLOCK_TAGS.has(tag)) { flush(); level = /^h[1-6]$/.test(tag) ? Number(tag[1]) : 0 }
    },
    ontext(text) {
      const t = text.replace(/[ \t\r\n]+/g, ' ')
      html += escapeHtml(t)
      plain += t
    },
    onclosetag(tag) {
      if (tag === 'strong' || tag === 'em') mark(tag, -1)
      else if (BLOCK_TAGS.has(tag)) { flush(); level = 0 }
    },
  }, { decodeEntities: true })
  parser.end(safe)
  flush()
  return { blocks, removedImages }
}

export const fromBlocks = (blocks: Pick<Block, 'tag' | 'html'>[]) =>
  blocks.map((b) => (b.tag === 'hr' ? '<hr>' : `<${b.tag}>${b.html}</${b.tag}>`)).join('')

/** The allowlist for stored chapters: p, h2, strong, em, br and hr, with no attributes (SEC7). */
export function cleanChapter(dirty: string): { html: string; removedImages: number; words: number } {
  const { blocks, removedImages } = toBlocks(dirty)
  const html = sanitizeHtml(fromBlocks(blocks), {
    allowedTags: ['p', 'h2', 'strong', 'em', 'br', 'hr'], allowedAttributes: {},
  }).replace(/<(br|hr) \/>/g, '<$1>')
  return { html, removedImages, words: countWords(plainText(html)) }
}

export const plainText = (html: string) =>
  html.replace(/<(?:\/p|\/h2|br|hr)>/g, ' ').replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&')

export const countWords = (text: string) => (text.match(/[\p{L}\p{N}][\p{L}\p{N}\p{M}'’_-]*/gu) ?? []).length
