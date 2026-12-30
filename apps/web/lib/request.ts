import 'server-only'
import { cookies, headers } from 'next/headers'
import { webEnv } from '@app/core/env'
import type { Visitor } from '@app/core/auth'
import { cookieClient } from '@app/core/supabase'

/** The header is chosen per host and must be one that visitors cannot set themselves (ARCHITECTURE 10.5). */
export function visitorFrom(h: Headers): Visitor {
  const name = webEnv().CLIENT_IP_HEADER
  return { ip: (name && h.get(name)?.split(',')[0]?.trim()) || 'unknown', device: deviceLabel(h.get('user-agent') ?? '') }
}

function deviceLabel(ua: string): string {
  const find = (list: [RegExp, string][]) => list.find(([r]) => r.test(ua))?.[1]
  const browser = find([[/Edg\//, 'Edge'], [/Firefox\//, 'Firefox'], [/Chrome\/|CriOS\//, 'Chrome'], [/Safari\//, 'Safari']])
  const system = find([[/iPhone|iPad/, 'iOS'], [/Android/, 'Android'], [/Windows/, 'Windows'], [/Mac OS X/, 'macOS'], [/Linux/, 'Linux']])
  return browser && system ? `${browser} on ${system}` : (browser ?? system ?? 'Unknown device')
}

/** The Supabase client for this request. Its session lives in HttpOnly cookies. */
export async function sessionClient() {
  const [jar, h] = await Promise.all([cookies(), headers()])
  return cookieClient({
    getAll: () => jar.getAll(),
    setAll: (list) => {
      // Pages cannot set cookies. proxy.ts has already refreshed the session for them.
      try { for (const { name, value, options } of list) jar.set(name, value, options) } catch { /* see above */ }
    },
  }, visitorFrom(h).ip)
}
