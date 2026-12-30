import type { Block } from '@app/core/html'

const NUMBERED = /^(?:chapter|part|book|episode|chapitre)\s+(?:\d+|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\b/iu
const NAMED = /^(?:prologue|epilogue|interlude|foreword|afterword)(?:\s*[:.–—-].*)?$/iu
const ARABIC = /^(?:ال)?(?:فصل|باب|جزء|حلقة|بارت)(?=\s|$|[:.–—-])/u
const ARABIC_NAMED = /^(?:مقدمة|المقدمة|تمهيد|خاتمة|الخاتمة)(?:\s*[:.–—-].*)?$/u

const strip = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()

export const looksLikeHeading = (line: string) => {
  const text = line.trim()
  return text.length > 0 && text.length <= 80 && !/[،,;؛]$/.test(text)
    && [NUMBERED, NAMED, ARABIC, ARABIC_NAMED].some((r) => r.test(text))
}

export interface ProposedChapter { title: string; start: number; from: number; to: number }

/** Fixed rules, no AI: heading styles first, then lines such as "Chapter 3" or "الفصل الثالث" (ARCHITECTURE 12.1). */
export function proposeChapters(blocks: Block[], language: 'en' | 'ar'): ProposedChapter[] {
  const at = (test: (b: Block) => boolean) => blocks.flatMap((b, i) => (test(b) ? [i] : []))
  let heads: number[] = []
  // The highest level used at least twice is the chapter level. A single title above it is not a chapter.
  for (let level = 1; level <= 6 && heads.length < 2; level++) heads = at((b) => b.level === level)
  if (heads.length < 2) heads = at((b) => b.tag !== 'hr' && looksLikeHeading(strip(b.html)))
  if (heads.length < 2) heads = at((b) => b.level > 0).slice(0, 1).filter((i) => i === 0)

  const name = (n: number) => (language === 'ar' ? `الفصل ${n}` : `Chapter ${n}`)
  const title = (i: number, n: number) => Array.from(strip(blocks[i]!.html)).slice(0, 200).join('').trim() || name(n)
  if (!heads.length) return [{ title: name(1), start: 0, from: 0, to: blocks.length - 1 }]

  const chapters = heads.map((start, n) => ({
    title: title(start, n + 1), start, from: start + 1, to: (heads[n + 1] ?? blocks.length) - 1,
  }))
  // Text before the first heading is offered as its own chapter, so nothing disappears without the user seeing it.
  if (blocks.slice(0, heads[0]).some((b) => b.tag === 'p')) {
    chapters.unshift({ title: language === 'ar' ? 'البداية' : 'Opening', start: 0, from: 0, to: heads[0]! - 1 })
  }
  return chapters
}
