const PAGES: Record<string, string> = {
  library: '/library', finish: '/finish', suspended: '/suspended', new_password: '/reset-password?step=new',
}
/** Where to go after a sign-in step. `wanted` is only followed when it is a path on this site. */
export function goNext(next: string, wanted?: string | null): void {
  const safe = wanted && /^\/(?![/\\])/.test(wanted) ? wanted : null
  // A full load, so every page sees the new session.
  window.location.assign(next === 'library' && safe ? safe : (PAGES[next] ?? '/library'))
}
