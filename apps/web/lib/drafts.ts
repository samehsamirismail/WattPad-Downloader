/** Chapter text that has not reached the server yet. It stays on the device until it does (FR17). */
export interface Draft { title: string; html: string; version: number; at: string }

const key = (userId: string, chapterId: string) => `draft:${userId}:${chapterId}`

export function readDraft(userId: string, chapterId: string): Draft | null {
  try { return JSON.parse(localStorage.getItem(key(userId, chapterId)) ?? 'null') as Draft | null } catch { return null }
}
export function writeDraft(userId: string, chapterId: string, draft: Draft): void {
  // A full or blocked storage must not stop the person from typing. Saving to the server still runs.
  try { localStorage.setItem(key(userId, chapterId), JSON.stringify(draft)) } catch { /* see above */ }
}
export const dropDraft = (userId: string, chapterId: string) => localStorage.removeItem(key(userId, chapterId))
export const draftKeys = () => Object.keys(localStorage).filter((k) => k.startsWith('draft:'))
export const dropAllDrafts = () => { for (const k of draftKeys()) localStorage.removeItem(k) }

/** The server drops empty paragraphs, the spaces around a paragraph and the editor's `dir` attribute, so those don't make two versions differ. */
const tidy = (html: string) => html.replace(/<(p|h2) [^>]*>/g, '<$1>').replace(/(<(?:p|h2)>)\s+/g, '$1').replace(/\s+(<\/(?:p|h2)>)/g, '$1').replace(/<(p|h2)><\/\1>/g, '')
export const sameText = (a: { title: string; html: string }, b: { title: string; html: string }) => a.title === b.title && tidy(a.html) === tidy(b.html)
