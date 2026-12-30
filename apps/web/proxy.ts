import { randomBytes } from 'node:crypto'
import { NextResponse, type NextRequest } from 'next/server'
import { cookieClient } from '@app/core/supabase'
import { visitorFrom } from './lib/request.ts'

/** Refreshes the session and sets the content security policy. It does not decide permissions. */
export async function proxy(req: NextRequest) {
  const nonce = randomBytes(16).toString('base64')
  // The development server needs eval and its own inline styles. Production never gets either.
  const dev = process.env.NODE_ENV === 'development'
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    `style-src 'self' ${dev ? "'unsafe-inline'" : `'nonce-${nonce}'`}`,
    "img-src 'self' blob: data:", "font-src 'self'", "connect-src 'self'",
    "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
  ].join('; ')

  const changed: { name: string; value: string; options: object }[] = []
  if (req.cookies.getAll().some((c) => c.name.startsWith('session'))) {
    const client = cookieClient({
      getAll: () => req.cookies.getAll(),
      setAll: (list) => {
        changed.push(...list)
        for (const { name, value } of list) req.cookies.set(name, value)
      },
    }, visitorFrom(req.headers).ip)
    await client.auth.getClaims().catch(() => null) // the page's own guard answers if this fails
  }

  const headers = new Headers(req.headers)
  headers.set('content-security-policy', policy) // Next.js reads the nonce from here
  headers.set('x-path', req.nextUrl.pathname)
  const res = NextResponse.next({ request: { headers } })
  for (const { name, value, options } of changed) res.cookies.set(name, value, options)
  res.headers.set('Content-Security-Policy', policy)
  res.headers.set('Cache-Control', 'private, no-store')
  return res
}

export const config = { matcher: ['/((?!api/|_next/static|_next/image|favicon.ico).*)'] }
