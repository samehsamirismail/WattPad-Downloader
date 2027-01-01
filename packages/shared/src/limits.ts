/** Values from the PRD that clients also need. Server-only limits are in packages/core/src/limits.ts. */
export const MAX_CHAPTERS = 200
export const MAX_WORDS = 500_000
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024
export const MAX_COVER_BYTES = 5 * 1024 * 1024
export const MIN_PASSWORD = 15
export const CODE_LENGTH = 6
export const RESEND_SECONDS = 60
export const FILE_DAYS = 30

// D5 is open, so this is a plain description and not a brand. Change it here once a name is chosen.
export const PRODUCT_NAME = 'Samir Bookstore'

/** What a story and its chapters are called until the writer names them. */
export const UNTITLED = { en: 'Untitled story', ar: 'قصة بلا عنوان' } as const
export const UNNAMED = 'Unnamed author'
export const newChapterName = (language: 'en' | 'ar', n: number) => (language === 'ar' ? `الفصل ${n}` : `Chapter ${n}`)

/** Raise a version whenever the wording changes. It is stored with each acceptance (FR9, FR12). */
export const WORDING = {
  age: { version: '2026-12-30', text: 'I am 18 or older' },
  terms: { version: '2027-01-01' },
  privacy: { version: '2027-01-01' },
  rights: {
    version: '2026-12-30',
    author: 'I wrote this story',
    permission: "I have the author's permission",
  },
} as const
