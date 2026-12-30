import type { Book } from '../../apps/worker/src/book.ts'

/** Invented text only (ARCHITECTURE 15). */
const EN = 'The lamp keeper climbed the stairs before the tide turned, counting each step as her mother had taught her.'
const AR = 'صعد حارس المنارة الدرج قبل أن يتغير المد، وعدّ كل درجة كما علمته أمه منذ زمن بعيد.'
const MIXED = 'قالت له: Meet me at the harbour ثم أغلقت الباب خلفها بهدوء.'

export const chapterHtml = (sentence: string, paragraphs: number) =>
  Array.from({ length: paragraphs }, (_, i) =>
    (i % 9 === 4 ? '<hr>' : '') + `<p>${sentence} <strong>${i + 1}</strong> <em>${sentence.slice(0, 12)}</em></p>`).join('')

export function makeBook(kind: 'english' | 'arabic' | 'mixed', chapters: number, paragraphs: number): Book {
  const ar = kind !== 'english'
  const sentence = { english: EN, arabic: AR, mixed: MIXED }[kind]
  return {
    id: '3f0c4b9e-6d1a-4a55-9a53-0d3c1f6b2a11',
    title: { english: 'The keeper & the <tide>', arabic: 'حارس المنارة', mixed: 'المنارة: The Lighthouse' }[kind],
    author: ar ? 'ليلى حسن' : 'Layla Hassan', language: ar ? 'ar' : 'en', dir: ar ? 'rtl' : 'ltr',
    description: 'A made-up story for tests.', cover: null,
    chapters: Array.from({ length: chapters }, (_, i) => ({
      id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
      title: ar ? `الفصل ${i + 1}` : `Chapter ${i + 1}: "Storm"`,
      html: `<h2>${ar ? 'البداية' : 'Morning'}</h2>${chapterHtml(sentence, paragraphs)}<p>One<br>two</p>`,
    })),
  }
}
