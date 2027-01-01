export const ERROR_STATUS = {
  INVALID_INPUT: 400,
  SIGN_IN_REQUIRED: 401,
  WRONG_DETAILS: 401,
  CODE_WRONG: 401,
  CODE_EXPIRED: 401,
  ACCOUNT_SUSPENDED: 403,
  ACCOUNT_UNFINISHED: 403,
  RECENT_SIGN_IN_REQUIRED: 403,
  SECOND_FACTOR_REQUIRED: 403,
  STORY_BLOCKED: 403,
  BAD_ORIGIN: 403,
  NOT_FOUND: 404,
  CHAPTER_CONFLICT: 409,
  LINK_REQUIRED: 409,
  RIGHTS_REQUIRED: 409,
  NO_CHAPTERS: 409,
  NOTHING_TO_PUBLISH: 409,
  CHAPTER_LIMIT_REACHED: 409,
  WORD_LIMIT_REACHED: 409,
  LAST_METHOD: 409,
  FILE_EXPIRED: 410,
  LINK_EXPIRED: 410,
  FILE_TOO_LARGE: 413,
  UNSUPPORTED_TYPE: 415,
  UNREADABLE_FILE: 422,
  NO_TEXT_FOUND: 422,
  WEAK_PASSWORD: 422,
  RATE_LIMITED: 429,
  CODE_LOCKED: 429,
  SMS_PAUSED: 429,
  INTERNAL: 500,
  UNAVAILABLE: 503,
} as const

export type ErrorCode = keyof typeof ERROR_STATUS

/** Codes a job can end with (ARCHITECTURE 13.2). */
export type JobErrorCode =
  | 'CHAPTER_UNREADABLE' | 'TIMED_OUT' | 'STORAGE_FAILED' | 'UNKNOWN'
  | 'UNREADABLE_FILE' | 'NO_TEXT_FOUND'

export interface ErrorBody {
  error: {
    code: ErrorCode
    message: string
    retryAt: string | null
    fields: Record<string, string> | null
    reference: string
  }
}

/** Screen text by code, from DESIGN 9.3. Codes that need a value are filled in by `errorText`. */
const TEXT: Record<ErrorCode, string> = {
  INVALID_INPUT: 'Some details need another look.',
  SIGN_IN_REQUIRED: 'Sign in to continue.',
  WRONG_DETAILS: "Those details don't match. Try again or reset your password.",
  CODE_WRONG: "That code isn't right. Check it and try again.",
  CODE_EXPIRED: 'This code has expired. Send a new one.',
  ACCOUNT_SUSPENDED: 'This account is suspended.',
  ACCOUNT_UNFINISHED: 'Finish creating your account first.',
  RECENT_SIGN_IN_REQUIRED: "Confirm it's you to make this change.",
  SECOND_FACTOR_REQUIRED: 'Enter the code from your authenticator app.',
  STORY_BLOCKED: "This story is blocked, so it can't be converted, downloaded or published.",
  BAD_ORIGIN: 'This request came from another website. Open the page again and retry.',
  NOT_FOUND: 'Page not found',
  CHAPTER_CONFLICT: 'This chapter changed on another device',
  LINK_REQUIRED:
    'An account already uses this email. Sign in the way you usually do, then add this method in account settings.',
  RIGHTS_REQUIRED: 'Tell us who wrote this story first.',
  NO_CHAPTERS: 'Add your first chapter before you convert.',
  NOTHING_TO_PUBLISH: 'Write something before you publish.',
  CHAPTER_LIMIT_REACHED: 'This story has 200 chapters, which is the most it can hold.',
  WORD_LIMIT_REACHED: 'This story would pass 500,000 words, which is the most it can hold.',
  LAST_METHOD: 'Add another method before removing this one.',
  FILE_EXPIRED: 'This file has expired. Convert it again.',
  LINK_EXPIRED: 'This download link has expired. Download the file again from your story.',
  FILE_TOO_LARGE: 'This file is larger than 10 MB. Split it into smaller files.',
  UNSUPPORTED_TYPE: "We can't read this type of file. Use DOCX, TXT or HTML.",
  UNREADABLE_FILE: "We couldn't open this file. Save a new copy and try that one.",
  NO_TEXT_FOUND: "We found no text in this file. Scanned pages don't contain text we can read.",
  WEAK_PASSWORD: 'This password has appeared in a data leak or is too easy to guess. Choose another one.',
  RATE_LIMITED: 'Too many attempts.',
  CODE_LOCKED: 'Too many attempts.',
  SMS_PAUSED: "We can't send text messages right now. Use another way to sign in.",
  INTERNAL: 'Something went wrong on our side. Try again.',
  UNAVAILABLE: "We can't reach the service right now. Try again in a moment.",
}

export const JOB_ERROR_TEXT: Record<JobErrorCode, string> = {
  CHAPTER_UNREADABLE: "We couldn't read one of the chapters.",
  TIMED_OUT: 'This took too long, so we stopped it.',
  STORAGE_FAILED: "We couldn't save the file.",
  UNKNOWN: "We couldn't make this file.",
  UNREADABLE_FILE: TEXT.UNREADABLE_FILE,
  NO_TEXT_FOUND: TEXT.NO_TEXT_FOUND,
}

export function errorText(code: ErrorCode, retryAt?: string | Date | null): string {
  if (!retryAt || !['RATE_LIMITED', 'CODE_LOCKED'].includes(code)) return TEXT[code]
  const when = new Date(retryAt)
  const minutes = Math.max(1, Math.ceil((when.getTime() - Date.now()) / 60_000))
  if (code === 'CODE_LOCKED') {
    return `Too many attempts. Send a new code in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`
  }
  if (minutes < 60) return `Too many attempts. Try again in ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}.`
  return `Too many attempts. Try again at ${when.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}.`
}
