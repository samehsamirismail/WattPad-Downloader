import type { QuickStart } from '@app/shared/schemas'

/**
 * A first page written on the home page before signing in. It stays in this tab only, so the next person on a shared
 * computer does not receive it.
 */
const KEY = 'start'

export function keepStart(start: QuickStart): void {
  try { sessionStorage.setItem(KEY, JSON.stringify(start)) } catch { /* storage is off, so the library opens without it */ }
}
export const hasStart = () => { try { return sessionStorage.getItem(KEY) !== null } catch { return false } }
export function takeStart(): QuickStart | null {
  try {
    const found = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as QuickStart | null
    sessionStorage.removeItem(KEY)
    return found
  } catch { return null }
}
