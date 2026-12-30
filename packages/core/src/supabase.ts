import 'server-only'
import { createServerClient, type CookieMethodsServer } from '@supabase/ssr'
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { sharedEnv } from './env.ts'

const timedFetch: typeof fetch = (input, init) =>
  fetch(input, { ...init, signal: init?.signal ?? AbortSignal.timeout(10_000) })

let admin: SupabaseClient | undefined
/** Full rights. Use for storage and for admin calls on users, never with a user's session. */
export function adminClient(): SupabaseClient {
  return (admin ??= createClient(sharedEnv().SUPABASE_URL, sharedEnv().SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }))
}

// Supabase counts requests by the visitor's address and not by our server's.
const forwarded = (ip: string) => ({ 'Sb-Forwarded-For': ip })

/** For calls whose session must not reach the browser. */
export function throwawayClient(ip: string): SupabaseClient {
  return createClient(sharedEnv().SUPABASE_URL, sharedEnv().SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: forwarded(ip), fetch: timedFetch },
  })
}

/** Keeps the session in HttpOnly cookies, which no browser script can read (SEC4). */
export function cookieClient(cookies: CookieMethodsServer, ip: string): SupabaseClient {
  // The two packages ship separate copies of the same class type, so TypeScript needs a hand here.
  const make = createServerClient as unknown as (url: string, key: string, options: object) => SupabaseClient
  return make(sharedEnv().SUPABASE_URL, sharedEnv().SUPABASE_SECRET_KEY, {
    cookies,
    cookieOptions: {
      name: 'session', httpOnly: true, sameSite: 'lax', path: '/',
      secure: sharedEnv().APP_ENV !== 'local',
    },
    global: { headers: forwarded(ip), fetch: timedFetch },
  })
}
