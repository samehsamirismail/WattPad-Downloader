import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { startFacebook, type Person } from '../support/fake-facebook.ts'
import { codeFor, newEmail, Visitor } from '../support/client.ts'

let facebook: Awaited<ReturnType<typeof startFacebook>>
beforeAll(async () => { facebook = await startFacebook() })
afterAll(() => facebook.stop())
const person = (email?: string): Person => ({ id: String(Date.now()) + Math.floor(Math.random() * 1e6), name: 'Test Person', ...(email && { email }) })

test('a first visit asks for the consents, later visits go to the library', async () => {
  const p = person(newEmail()), v = new Visitor()
  expect(await facebook.signIn(v, p)).toBe('/finish')
  await v.ok('POST', '/auth/complete', { ageConfirmed: true, termsAccepted: true })
  expect(await facebook.signIn(new Visitor(), p)).toBe('/library')
})
test('without an email, a contact is needed before the account opens', async () => {
  const v = new Visitor(), email = newEmail()
  expect(await facebook.signIn(v, person())).toBe('/finish')
  expect((await v.api('POST', '/auth/complete', { ageConfirmed: true, termsAccepted: true })).status).toBe(400)
  await v.ok('POST', '/me/contact', { email })
  await v.ok('POST', '/auth/code/verify', { purpose: 'contact', contact: { email }, code: await codeFor(email) })
  expect(await v.ok('POST', '/auth/complete', { ageConfirmed: true, termsAccepted: true })).toEqual({ next: 'library' })
})
test('the same email is never merged into an existing account (FR7)', async () => {
  const owner = await new Visitor().signUp(), p = person(owner.email)
  for (let i = 0; i < 2; i++) {
    const v = new Visitor()
    expect(await facebook.signIn(v, p)).toBe('/sign-in?problem=link')
    expect((await v.api('GET', '/me')).status).toBe(401)
  }
  expect((await owner.ok('GET', '/me')).methods).toHaveLength(1)
})
test('a signed-in person can add Facebook, use it and remove it', async () => {
  const owner = await new Visitor().signUp(), p = person(owner.email)
  expect(await facebook.signIn(owner, p, true)).toBe('/account?added=1')
  const v = new Visitor()
  expect(await facebook.signIn(v, p)).toBe('/library')
  expect((await v.ok('GET', '/me')).id).toBe(owner.id)
  const method = (await owner.ok('GET', '/me')).methods.find((m: { provider: string }) => m.provider === 'facebook')
  await owner.ok('DELETE', `/me/methods/${method.id}`)
  expect(await facebook.signIn(new Visitor(), p)).toBe('/sign-in?problem=link')
})
test('an account that belongs to someone else cannot be added', async () => {
  const p = person(newEmail()), first = new Visitor()
  await facebook.signIn(first, p)
  await first.ok('POST', '/auth/complete', { ageConfirmed: true, termsAccepted: true })
  expect(await facebook.signIn(await new Visitor().signUp(), p, true)).toBe('/account?problem=taken')
})
test('canceling returns to sign-in without a message', async () => {
  expect(await facebook.signIn(new Visitor(), 'cancel')).toBe('/sign-in')
})
test('a made-up code is refused', async () => {
  const res = await new Visitor().raw('GET', `/api/v1/auth/oauth/callback?provider=facebook&code=${randomUUID()}`)
  expect(res.headers.get('location')).toMatch(/\/sign-in\?problem=provider$/)
})
