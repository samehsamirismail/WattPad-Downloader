import { createHmac, randomUUID } from 'node:crypto'
import pg from 'pg'
import type { Chapter, Conversion, ImportView, Story } from '../../packages/shared/src/schemas.ts'

export const ORIGIN = process.env.APP_ORIGIN ?? 'http://localhost:3000'
const MAILPIT = process.env.MAILPIT_URL ?? 'http://127.0.0.1:54324'
export const PASSWORD = 'zebrafish garden lantern seven'
/** The database owner, for setting up and looking behind the API. */
export const sql = async <T extends object = Record<string, unknown>>(text: string, values: unknown[] = []): Promise<T[]> => {
  const c = new pg.Client({ connectionString: process.env.OWNER_DATABASE_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres' })
  await c.connect()
  try { return (await c.query(text, values)).rows as T[] } finally { await c.end() }
}

export interface Answer<T = any> { status: number; body: T; headers: Headers } // eslint-disable-line @typescript-eslint/no-explicit-any

/** One visitor with their own cookies and address. */
export class Visitor {
  readonly ip = randomUUID()
  cookies = new Map<string, string>()
  id = ''
  email = ''

  async raw(method: string, path: string, init: { body?: BodyInit; headers?: Record<string, string> } = {}): Promise<Response> {
    const res = await fetch(new URL(path, ORIGIN), {
      method, redirect: 'manual', ...(init.body !== undefined && { body: init.body }),
      headers: { origin: ORIGIN, 'x-test-ip': this.ip, 'user-agent': 'Chrome/1 Linux', cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; '), ...init.headers },
    })
    for (const line of res.headers.getSetCookie()) {
      const [pair = '', ...rest] = line.split(';')
      const at = pair.indexOf('=')
      const gone = rest.some((r) => /max-age=0/i.test(r)) || pair.slice(at + 1) === ''
      if (gone) this.cookies.delete(pair.slice(0, at)); else this.cookies.set(pair.slice(0, at), pair.slice(at + 1))
    }
    return res
  }
  async api<T = any>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Answer<T>> { // eslint-disable-line @typescript-eslint/no-explicit-any
    const res = await this.raw(method, `/api/v1${path}`, body instanceof FormData ? { body, headers }
      : body === undefined ? { headers } : { body: JSON.stringify(body), headers: { 'content-type': 'application/json', ...headers } })
    const text = await res.text()
    let parsed: unknown = text
    try { parsed = text ? JSON.parse(text) : null } catch { /* a file */ }
    return { status: res.status, body: parsed as T, headers: res.headers }
  }
  async ok<T = any>(method: string, path: string, body?: unknown): Promise<T> { // eslint-disable-line @typescript-eslint/no-explicit-any
    const a = await this.api<T>(method, path, body)
    if (a.status >= 300) throw new Error(`${method} ${path} answered ${a.status}: ${JSON.stringify(a.body)}`)
    return a.body
  }

  async signUp(email = newEmail()): Promise<this> {
    await this.ok('POST', '/auth/sign-up', { email, password: PASSWORD, ageConfirmed: true, termsAccepted: true })
    const { next } = await this.ok('POST', '/auth/code/verify', { purpose: 'sign_up', email, code: await codeFor(email), password: PASSWORD })
    if (next !== 'library') throw new Error(`Expected library, got ${next}`)
    this.email = email
    this.id = (await this.ok('GET', '/me')).id
    return this
  }
  story = (over: object = {}) => this.ok<Story>('POST', '/stories', { title: 'Zebrafish', authorName: 'A. Writer', language: 'en', rights: 'author', ...over })
  chapter = (story: string, title = 'One', html = '<p>The zebrafish swam.</p>') => this.ok<Chapter>('POST', `/stories/${story}/chapters`, { title, html })
  upload = (story: string, name: string, bytes: Uint8Array | string) => this.api<ImportView>('POST', `/stories/${story}/imports`, fileForm(name, bytes))
}

export const fileForm = (name: string, bytes: Uint8Array | string) => {
  const form = new FormData()
  form.append('file', new File([bytes as BlobPart], name))
  return form
}
export const newEmail = () => `u-${randomUUID().slice(0, 13)}@zebrafish.test`
export const newPhone = () => `+9665${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

export async function mailsTo(address: string): Promise<{ ID: string; Subject: string }[]> {
  const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${address}"`)}`)
  return ((await res.json()) as { messages: { ID: string; Subject: string }[] }).messages
}
/** The newest code sent to an address. `after` is the number of messages that were there before. */
export async function codeFor(address: string, after = 0): Promise<string> {
  for (let i = 0; i < 40; i++) {
    const found = await mailsTo(address)
    if (found.length > after) {
      const mail = (await (await fetch(`${MAILPIT}/api/v1/message/${found[0]!.ID}`)).json()) as { Text: string }
      const code = /\b\d{6}\b/.exec(mail.Text)?.[0]
      if (code) return code
    }
    await wait(150)
  }
  throw new Error(`No code arrived for ${address}`)
}
export const smsBox = (phone: string) => `${phone.slice(1)}@sms.test`

export async function until<T>(read: () => Promise<T>, good: (v: T) => boolean, seconds = 40): Promise<T> {
  const end = Date.now() + seconds * 1000
  for (;;) {
    const v = await read()
    if (good(v)) return v
    if (Date.now() > end) throw new Error(`Timed out. Last value: ${JSON.stringify(v)}`)
    await wait(300)
  }
}
export const finished = (v: Visitor, id: string) =>
  until(() => v.ok<Conversion>('GET', `/conversions/${id}`), (c) => !['waiting', 'converting'].includes(c.status))
export const read = (v: Visitor, id: string) =>
  until(() => v.ok<ImportView>('GET', `/imports/${id}`), (c) => !['waiting', 'running'].includes(c.status))

/** RFC 6238, as an authenticator app does it. */
export function totp(secret: string, at = Date.now()): string {
  const bits = [...secret.replace(/=+$/, '')].map((c) => 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0')).join('')
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)))
  const step = Buffer.alloc(8)
  step.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)))
  const h = createHmac('sha1', key).update(step).digest()
  return String((h.readUInt32BE(h[19]! & 15) & 0x7fffffff) % 1_000_000).padStart(6, '0')
}
export async function makeAdmin(): Promise<Visitor> {
  const admin = await new Visitor().signUp()
  await sql('select app.grant_admin($1, true, $2)', [admin.id, 'test'])
  const { factorId, secret } = await admin.ok('POST', '/auth/mfa/enroll', {})
  await admin.ok('POST', '/auth/mfa/verify', { factorId, code: totp(secret) })
  return admin
}
