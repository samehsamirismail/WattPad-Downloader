import { strFromU8, unzipSync } from 'fflate'
import mammoth from 'mammoth'
import type { StoredProposal } from '@app/core/imports'
import { countWords, plainText, toBlocks } from '@app/core/html'
import { looksLikeHeading, proposeChapters } from './split.ts'

export class ReadError extends Error {
  readonly code: 'UNREADABLE_FILE' | 'NO_TEXT_FOUND'
  constructor(code: 'UNREADABLE_FILE' | 'NO_TEXT_FOUND') {
    super(code)
    this.code = code
  }
}

const MAX_UNPACKED = 100 * 1024 * 1024
const MAX_ENTRIES = 2000

/** Reads the zip listing before anything is unpacked (SEC6). */
export function checkDocx(bytes: Uint8Array): void {
  let total = 0
  let entries = 0
  let hasDocument = false
  const rels = unzipSync(bytes, {
    filter: (f) => {
      total += f.originalSize
      entries++
      if (total > MAX_UNPACKED || entries > MAX_ENTRIES) throw new ReadError('UNREADABLE_FILE')
      if (/vbaProject|vbaData|\/activeX\/|\/embeddings\//i.test(f.name)) throw new ReadError('UNREADABLE_FILE')
      if (f.name === 'word/document.xml') hasDocument = true
      return f.name.endsWith('.rels') && f.originalSize < 5_000_000
    },
  })
  if (!hasDocument) throw new ReadError('UNREADABLE_FILE')
  for (const file of Object.values(rels)) {
    for (const [tag] of strFromU8(file).matchAll(/<Relationship\b[^>]*>/g)) {
      // A link in the text is harmless. Anything else that points outside the file is refused.
      if (/TargetMode\s*=\s*["']External["']/i.test(tag) && !/relationships\/hyperlink["']/i.test(tag)) {
        throw new ReadError('UNREADABLE_FILE')
      }
    }
  }
}

/** UTF-8 or UTF-16 first, then the older Windows encoding for the story's language (ARCHITECTURE 6.2). */
export function decodeText(bytes: Uint8Array, language: 'en' | 'ar'): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes)
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder(language === 'ar' ? 'windows-1256' : 'windows-1252').decode(bytes)
  }
}

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export function textToHtml(text: string): string {
  const clean = text.replace(/\r\n?/g, '\n')
  // With blank lines, a paragraph can run over several lines. Without them, each line is a paragraph.
  const parts = /\n[ \t]*\n/.test(clean)
    // A line such as "Chapter 3" stands alone, even when its text starts on the next line.
    ? clean.split('\n').map((l) => (looksLikeHeading(l) ? `\n${l}\n` : l)).join('\n').split(/\n[ \t]*\n/).map((p) => p.trim())
    : clean.split('\n')
  return parts.map((p) => `<p>${escape(p).replaceAll('\n', '<br>')}</p>`).join('')
}

export async function readSource(bytes: Buffer, type: 'docx' | 'txt' | 'html', language: 'en' | 'ar'): Promise<StoredProposal> {
  let html: string
  if (type === 'docx') {
    try {
      checkDocx(bytes)
      const result = await mammoth.convertToHtml({ buffer: bytes }, {
        // Images are counted and dropped by the cleaner, so skip decoding them.
        convertImage: mammoth.images.imgElement(async () => ({ src: '' })),
        styleMap: ["p[style-name='Title'] => h1:fresh"],
      })
      html = result.value
    } catch (e) {
      throw e instanceof ReadError ? e : new ReadError('UNREADABLE_FILE')
    }
  } else {
    const text = decodeText(bytes, language)
    html = type === 'txt' ? textToHtml(text) : text
  }
  const { blocks, removedImages } = toBlocks(html)
  if (!blocks.some((b) => b.tag !== 'hr')) throw new ReadError('NO_TEXT_FOUND')
  return {
    removedImages,
    chapters: proposeChapters(blocks, language),
    blocks: blocks.map((b) => ({ tag: b.tag, html: b.html, words: countWords(plainText(b.html)) })),
  }
}
