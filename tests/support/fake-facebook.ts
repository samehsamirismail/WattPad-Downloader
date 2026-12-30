import { createServer } from 'node:http'
import { randomUUID } from 'node:crypto'
import { ORIGIN, type Visitor } from './client.ts'

export interface Person { id: string; name: string; email?: string }
/** Answers like Facebook on port 54330, where supabase/config.jsonc points the local provider. */
export async function startFacebook() {
  const codes = new Map<string, Person>()
  const server = createServer((req, res) => {
    const url = new URL(req.url!, 'http://x')
    const send = (body: object) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(body)) }
    let raw = ''
    req.on('data', (d) => { raw += String(d) }).on('end', () => {
      if (url.pathname === '/oauth/access_token') {
        const code = new URLSearchParams(raw).get('code') ?? url.searchParams.get('code') ?? ''
        return send({ access_token: code, token_type: 'bearer', expires_in: 3600 })
      }
      const token = url.searchParams.get('access_token') ?? (req.headers.authorization ?? '').replace(/^Bearer /i, '')
      const p = codes.get(token)
      if (!p) { res.statusCode = 400; return send({ error: { message: 'unknown' } }) }
      send({ id: p.id, name: p.name, email: p.email, first_name: p.name, last_name: '', picture: { data: { url: '' } } })
    })
  })
  await new Promise<void>((ok) => server.listen(54330, '0.0.0.0', ok))

  /** Goes through the redirects a browser would follow, and returns the page the visitor lands on. */
  const signIn = async (v: Visitor, person: Person | 'cancel', link = false): Promise<string> => {
    const { url } = await v.ok<{ url: string }>('POST', '/auth/oauth/start', { provider: 'facebook', link })
    // When linking, Supabase answers with the provider's own address straight away.
    const dialog = url.includes('/dialog/oauth') ? new URL(url)
      : new URL((await fetch(url, { redirect: 'manual' })).headers.get('location')!)
    const back = new URL(dialog.searchParams.get('redirect_uri')!)
    back.searchParams.set('state', dialog.searchParams.get('state')!)
    if (person === 'cancel') back.searchParams.set('error', 'access_denied')
    else { const code = randomUUID(); codes.set(code, person); back.searchParams.set('code', code) }
    const done = new URL((await fetch(back, { redirect: 'manual' })).headers.get('location')!)
    const res = await v.raw('GET', done.pathname + done.search)
    return new URL(res.headers.get('location')!, ORIGIN).toString().replace(ORIGIN, '')
  }
  return { signIn, stop: () => new Promise((ok) => server.close(ok)) }
}
