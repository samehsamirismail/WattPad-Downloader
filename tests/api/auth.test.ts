import { randomUUID } from 'node:crypto'
import { describe, expect, test } from 'vitest'
import { clear } from '../../packages/core/src/limits.ts'
import { codeFor, mailsTo, newEmail, newPhone, ORIGIN, PASSWORD, smsBox, sql, Visitor } from '../support/client.ts'

describe.concurrent('email accounts', () => {
  test('sign up, sign out and sign in', async () => {
    const v = await new Visitor().signUp()
    expect([...v.cookies.keys()].every((k) => k.startsWith('session'))).toBe(true)
    await v.ok('POST', '/auth/sign-out')
    expect((await v.api('GET', '/me')).status).toBe(401)
    expect(await v.ok('POST', '/auth/sign-in', { email: v.email.toUpperCase(), password: PASSWORD })).toEqual({ next: 'library' })
    const consents = await sql<{ kind: string }>('select kind from app.consents where user_id = $1 order by kind', [v.id])
    expect(consents.map((c) => c.kind)).toEqual(['age', 'privacy', 'terms'])
  })

  test('session cookies are HttpOnly and SameSite', async () => {
    const v = await new Visitor().signUp()
    const res = await v.raw('POST', '/api/v1/auth/sign-in', { body: JSON.stringify({ email: v.email, password: PASSWORD }) })
    const lines = res.headers.getSetCookie()
    expect(lines.length).toBeGreaterThan(0)
    for (const line of lines) expect(line).toMatch(/HttpOnly/i)
    for (const line of lines) expect(line).toMatch(/SameSite=Lax/i)
  })

  test('sign-up needs both consents and a long password', async () => {
    const v = new Visitor()
    const res = await v.api('POST', '/auth/sign-up', { email: newEmail(), password: 'short', ageConfirmed: false, termsAccepted: true })
    expect(res.status).toBe(400)
    expect(Object.keys(res.body.error.fields).sort()).toEqual(['ageConfirmed', 'password'])
  })

  test('answers do not reveal who has an account', async () => {
    const known = await new Visitor().signUp()
    const v = new Visitor()
    const wrong = await v.api('POST', '/auth/sign-in', { email: known.email, password: 'not the right password' })
    const nobody = await v.api('POST', '/auth/sign-in', { email: newEmail(), password: 'not the right password' })
    expect([wrong.status, nobody.status]).toEqual([401, 401])
    expect({ ...wrong.body.error, reference: '' }).toEqual({ ...nobody.body.error, reference: '' })
    await clear('sendMinute', known.email)
    const reset = await Promise.all([known.email, newEmail()].map((email) => v.api('POST', '/auth/password/reset', { email })))
    expect(reset.map((r) => r.status)).toEqual([204, 204])
    // Signing up with a taken address looks the same and tells only the owner.
    await clear('sendMinute', known.email)
    const again = await new Visitor().api('POST', '/auth/sign-up', { email: known.email, password: PASSWORD, ageConfirmed: true, termsAccepted: true })
    expect(again.body).toEqual({ next: 'code' })
    await expect.poll(async () => (await mailsTo(known.email)).map((m) => m.Subject), { timeout: 8000 }).toContain('You already have an account')
  })

  test('a code works once and locks after five wrong tries', async () => {
    const v = new Visitor(), email = newEmail()
    await v.ok('POST', '/auth/sign-up', { email, password: PASSWORD, ageConfirmed: true, termsAccepted: true })
    const code = await codeFor(email)
    const wrong = code === '000000' ? '111111' : '000000'
    const tries = []
    for (let i = 0; i < 6; i++) tries.push(await v.api('POST', '/auth/code/verify', { purpose: 'sign_up', email, code: wrong }))
    expect(tries.map((t) => t.body.error.code)).toEqual(['CODE_WRONG', 'CODE_WRONG', 'CODE_WRONG', 'CODE_WRONG', 'CODE_LOCKED', 'CODE_LOCKED'])
    // Even the right code is refused now.
    expect((await v.api('POST', '/auth/code/verify', { purpose: 'sign_up', email, code })).body.error.code).toBe('CODE_LOCKED')

    const w = new Visitor(), other = newEmail()
    await w.ok('POST', '/auth/sign-up', { email: other, password: PASSWORD, ageConfirmed: true, termsAccepted: true })
    const good = await codeFor(other)
    await w.ok('POST', '/auth/code/verify', { purpose: 'sign_up', email: other, code: good, password: PASSWORD })
    expect((await new Visitor().api('POST', '/auth/code/verify', { purpose: 'sign_up', email: other, code: good })).status).toBe(401)
  })

  test('a second code within a minute is refused with the wait time', async () => {
    const v = new Visitor(), email = newEmail()
    await v.ok('POST', '/auth/password/reset', { email })
    const res = await v.api('POST', '/auth/password/reset', { email })
    expect(res.status).toBe(429)
    expect(Number(res.headers.get('retry-after'))).toBeGreaterThan(0)
    expect(new Date(res.body.error.retryAt).getTime()).toBeGreaterThan(Date.now())
  })

  test('five wrong passwords lock the account for a while, also for the right one', async () => {
    const owner = await new Visitor().signUp()
    for (let i = 0; i < 5; i++) expect((await new Visitor().api('POST', '/auth/sign-in', { email: owner.email, password: `wrong password number ${i}` })).status).toBe(401)
    expect((await new Visitor().api('POST', '/auth/sign-in', { email: owner.email, password: PASSWORD })).status).toBe(429)
    expect((await owner.api('GET', '/me')).status).toBe(200)
  })

  test('twenty wrong passwords from one address are the limit', async () => {
    const v = new Visitor()
    const all = await Promise.all(Array.from({ length: 21 }, () => v.api('POST', '/auth/sign-in', { email: newEmail(), password: 'wrong password again' })))
    expect(all.filter((r) => r.status === 429)).toHaveLength(1)
  })

  test('someone who starts a sign-up with a stolen address does not know the final password', async () => {
    const email = newEmail(), attacker = 'the attacker chose this one'
    await new Visitor().ok('POST', '/auth/sign-up', { email, password: attacker, ageConfirmed: true, termsAccepted: true })
    const owner = new Visitor()
    await owner.ok('POST', '/auth/code/verify', { purpose: 'sign_up', email, code: await codeFor(email), password: PASSWORD })
    expect((await new Visitor().api('POST', '/auth/sign-in', { email, password: attacker })).status).toBe(401)
    expect((await new Visitor().api('POST', '/auth/sign-in', { email, password: PASSWORD })).status).toBe(200)
  })

  test('a reset changes the password and ends other sessions', async () => {
    const old = await new Visitor().signUp()
    const v = new Visitor(), before = (await mailsTo(old.email)).length
    await clear('sendMinute', old.email)
    await v.ok('POST', '/auth/password/reset', { email: old.email })
    const code = await codeFor(old.email, before)
    expect(await v.ok('POST', '/auth/code/verify', { purpose: 'reset', email: old.email, code })).toEqual({ next: 'new_password' })
    await v.ok('POST', '/auth/password/update', { password: 'a completely new password' })
    expect((await old.api('GET', '/me')).status).toBe(401)
    expect((await v.api('GET', '/me')).status).toBe(200)
    expect((await new Visitor().api('POST', '/auth/sign-in', { email: old.email, password: PASSWORD })).status).toBe(401)
  })
})

describe.concurrent('mobile numbers (test sender)', () => {
  test('a new number finishes the account first', async () => {
    const v = new Visitor(), phone = newPhone()
    await v.ok('POST', '/auth/code/send', { purpose: 'phone', phone })
    const code = await codeFor(smsBox(phone))
    expect(await v.ok('POST', '/auth/code/verify', { purpose: 'phone', phone, code })).toEqual({ next: 'finish' })
    expect((await v.api('GET', '/stories')).body.error.code).toBe('ACCOUNT_UNFINISHED')
    expect(await v.ok('POST', '/auth/complete', { ageConfirmed: true, termsAccepted: true })).toEqual({ next: 'library' })
    expect((await v.ok('GET', '/me')).phone).toBe(phone)
  })
  test('other countries are refused', async () => {
    expect((await new Visitor().api('POST', '/auth/code/send', { purpose: 'phone', phone: '+14155550100' })).body.error.code).toBe('SMS_PAUSED')
  })
  test('the hook refuses calls without a valid signature', async () => {
    const res = await new Visitor().raw('POST', '/api/hooks/send-sms', {
      body: JSON.stringify({ user: { phone: '966500000000' }, sms: { otp: '123456' } }),
      headers: { 'webhook-id': randomUUID(), 'webhook-timestamp': String(Math.floor(Date.now() / 1000)), 'webhook-signature': 'v1,bad' },
    })
    expect(res.status).toBe(401)
  })
})

describe.concurrent('sensitive changes', () => {
  const stale = (v: Visitor) => sql("update app.sessions set authenticated_at = now() - interval '11 minutes' where user_id = $1", [v.id])

  test('need a recent sign-in, by password or code', async () => {
    const v = await new Visitor().signUp()
    await stale(v)
    const change = () => v.api('POST', '/auth/password/update', { password: 'another long password' })
    expect((await change()).body.error.code).toBe('RECENT_SIGN_IN_REQUIRED')
    expect((await v.api('POST', '/me/delete')).body.error.code).toBe('RECENT_SIGN_IN_REQUIRED')
    expect((await v.api('POST', '/auth/confirm', { password: 'not my password at all' })).status).toBe(401)
    await v.ok('POST', '/auth/confirm', { password: PASSWORD })
    expect((await change()).status).toBe(204)

    await stale(v)
    await clear('sendMinute', v.email)
    const before = (await mailsTo(v.email)).length
    await v.ok('POST', '/auth/code/send', { purpose: 'confirm' })
    await v.ok('POST', '/auth/code/verify', { purpose: 'confirm', code: await codeFor(v.email, before) })
    expect((await v.api('POST', '/auth/password/update', { password: 'and one more password' })).status).toBe(204)
  })

  test('a new email replaces the old one only after its code', async () => {
    const v = await new Visitor().signUp(), email = newEmail()
    await v.ok('POST', '/me/contact', { email })
    expect((await v.ok('GET', '/me')).email).toBe(v.email)
    await v.ok('POST', '/auth/code/verify', { purpose: 'contact', contact: { email }, code: await codeFor(email) })
    expect((await v.ok('GET', '/me')).email).toBe(email)
    expect((await new Visitor().api('POST', '/auth/sign-in', { email, password: PASSWORD })).status).toBe(200)
  })

  test('a mobile number can be added and removed, and the last method stays', async () => {
    const v = await new Visitor().signUp(), phone = newPhone()
    await v.ok('POST', '/me/contact', { phone })
    await v.ok('POST', '/auth/code/verify', { purpose: 'contact', contact: { phone }, code: await codeFor(smsBox(phone)) })
    const me = await v.ok('GET', '/me')
    expect(me.methods.map((m: { provider: string }) => m.provider).sort()).toEqual(['email', 'phone'])
    const [email, mobile] = ['email', 'phone'].map((p) => me.methods.find((m: { provider: string }) => m.provider === p).id)
    await v.ok('DELETE', `/me/methods/${email}`)
    expect((await v.api('DELETE', `/me/methods/${mobile}`)).body.error.code).toBe('LAST_METHOD')
    // The password no longer opens the account.
    expect((await new Visitor().api('POST', '/auth/sign-in', { email: v.email, password: PASSWORD })).status).toBe(401)
  })

  test('one device can sign out another', async () => {
    const here = await new Visitor().signUp()
    const there = new Visitor()
    await there.ok('POST', '/auth/sign-in', { email: here.email, password: PASSWORD })
    const { items } = await here.ok('GET', '/me/sessions')
    expect(items).toHaveLength(2)
    await here.ok('DELETE', `/me/sessions/${items.find((s: { current: boolean }) => !s.current).id}`)
    expect((await there.api('GET', '/me')).status).toBe(401)
    expect((await here.api('GET', '/me')).status).toBe(200)
  })
})

describe('requests from other places', () => {
  test('a change from another origin, or without one, is refused', async () => {
    const v = await new Visitor().signUp()
    expect((await v.api('POST', '/stories', {}, { origin: 'https://evil.example' })).body.error.code).toBe('BAD_ORIGIN')
    const res = await fetch(`${ORIGIN}/api/v1/stories`, { method: 'POST', body: '{}', headers: { cookie: [...v.cookies].map((c) => c.join('=')).join('; ') } })
    expect(res.status).toBe(403)
  })
  test('no answer allows another origin to read it', async () => {
    const res = await new Visitor().raw('GET', '/api/v1/me', { headers: { origin: 'https://evil.example' } })
    expect(res.headers.get('access-control-allow-origin')).toBeNull()
  })
  test('one address may send 100 public requests a minute', async () => {
    const v = new Visitor()
    const all = await Promise.all(Array.from({ length: 101 }, () => v.api('GET', '/auth/oauth/callback')))
    expect(all.filter((r) => r.status === 429)).toHaveLength(1)
  })
})
