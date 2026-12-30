import 'server-only'
import { randomBytes } from 'node:crypto'
import type { AuthError, Session, SupabaseClient } from '@supabase/supabase-js'
import { WORDING } from '@app/shared/limits'
import { encrypt } from './crypto.ts'
import { asUser, sql, type Tx } from './db.ts'
import { webEnv } from './env.ts'
import { AppError } from './errors.ts'
import { readClaims, requireRecentSignIn, type CurrentUser } from './guard.ts'
import { checkLimit, clear, count, nextSend, peek, refund, RULES } from './limits.ts'
import { describeError, log } from './log.ts'
import { sendMail } from './mail.ts'
import { assertSmsPossible } from './sms.ts'
import { throwawayClient } from './supabase.ts'

export interface Visitor { ip: string; device: string }
/** Where the website goes after a sign-in step. */
export type Next = 'library' | 'finish' | 'code' | 'new_password' | 'suspended'
export type Provider = 'email' | 'phone' | 'facebook' | 'apple'

const callback = (provider: string) => `${webEnv().APP_ORIGIN}/api/v1/auth/oauth/callback?provider=${provider}`

/** Known Supabase answers become our codes. Everything else is unexpected. */
function translate(error: AuthError): Error {
  if (error.code === 'weak_password') return new AppError('WEAK_PASSWORD')
  if (error.code === 'over_email_send_rate_limit' || error.code === 'over_sms_send_rate_limit' || error.status === 429) {
    return new AppError('RATE_LIMITED', { retryAt: new Date(Date.now() + 60_000) })
  }
  if (error.name === 'AuthRetryableFetchError' || error.status === 0 || (error.status ?? 0) >= 500) {
    return new AppError('UNAVAILABLE')
  }
  return error
}
function check<T extends { error: AuthError | null }>(result: T): T {
  if (result.error) throw translate(result.error)
  return result
}

// Codes ------------------------------------------------------------------------

/** Applies the sending limits. A new code also clears the lock on wrong attempts (SEC4). */
async function beforeSending(address: string, visitor: Visitor): Promise<void> {
  await checkLimit('sendIp', visitor.ip)
  await checkLimit('sendMinute', address)
  await checkLimit('sendHour', address)
  await clear('wrongCode', address)
  await clear('codeAlive', address)
  await count('codeAlive', address)
}

type Check = () => Promise<{ data: { session: Session | null }; error: AuthError | null }>

/** Runs one code check with the lock after five wrong attempts. */
async function verify(address: string, run: Check): Promise<Session> {
  // Count first and refund on success, so parallel guesses cannot slip past the lock.
  const used = await count('wrongCode', address)
  if (used.count > RULES.wrongCode.max) throw new AppError('CODE_LOCKED', { retryAt: await nextSend(address) })
  const { data, error } = await run()
  if (error || !data.session) {
    const known = error && translate(error)
    if (known instanceof AppError && known.code !== 'WEAK_PASSWORD') throw known
    log({ event: 'security', action: 'wrong_code' })
    if (used.count >= RULES.wrongCode.max) throw new AppError('CODE_LOCKED', { retryAt: await nextSend(address) })
    throw new AppError((await peek('codeAlive', address)) ? 'CODE_WRONG' : 'CODE_EXPIRED')
  }
  await clear('wrongCode', address)
  await clear('codeAlive', address)
  return data.session
}

// Sessions -----------------------------------------------------------------------

async function openProfile(tx: Tx, userId: string, displayName: string): Promise<void> {
  const made = await tx.insertInto('profiles').values({ user_id: userId, display_name: displayName.slice(0, 100) })
    .onConflict((c) => c.column('user_id').doNothing()).returning('user_id').executeTakeFirst()
  if (!made) return
  await tx.insertInto('consents').values((['age', 'terms', 'privacy'] as const).map((kind) => (
    { user_id: userId, kind, wording_version: WORDING[kind].version }))).execute()
}

interface Finish {
  provider: Provider
  visitor: Visitor
  /** The user who was signed in before this step, if any. Proves a "link this method" request. */
  previous?: CurrentUser | null
  /** Set when the person has already accepted the terms, which is the case for email sign-up. */
  accepted?: boolean
}

/**
 * Every sign-in ends here. It hands over the session only if the method is on our own list (FR7),
 * because Supabase links accounts with the same email by itself (ARCHITECTURE 8.3).
 */
async function finishSignIn(client: SupabaseClient, session: Session, f: Finish): Promise<Next> {
  const claims = await readClaims(client, session.access_token)
  if (!claims) throw new AppError('SIGN_IN_REQUIRED')
  const actor = { id: claims.sub, aal: claims.aal }
  const social = f.provider === 'facebook' || f.provider === 'apple'
  const identity = social ? session.user.identities?.find((i) => i.provider === f.provider) : undefined
  const providerUserId = social ? identity?.id : claims.sub

  const next = await asUser(actor, async (tx): Promise<Next | null> => {
    if (!providerUserId) return null
    const known = await tx.selectFrom('sign_in_methods').select('id')
      .where('provider', '=', f.provider).where('provider_user_id', '=', providerUserId).executeTakeFirst()
    let profile = await tx.selectFrom('profiles').select('status').executeTakeFirst()
    if (profile?.status === 'deleting') return null
    if (!known) {
      if (profile && f.previous?.id !== claims.sub) return null
      await tx.insertInto('sign_in_methods')
        .values({ user_id: claims.sub, provider: f.provider, provider_user_id: providerUserId }).execute()
    }
    // Apple's token is kept only because deleting the account must revoke it (PRD 11.1).
    if (f.provider === 'apple' && session.provider_refresh_token) {
      await tx.updateTable('sign_in_methods')
        .set({ apple_token_encrypted: encrypt(webEnv().TOKEN_ENCRYPTION_KEY, session.provider_refresh_token) })
        .where('provider', '=', 'apple').execute()
    }
    if (f.accepted && !profile) {
      await openProfile(tx, claims.sub, '')
      profile = { status: 'active' }
    }
    if (f.previous?.id === claims.sub) {
      await tx.updateTable('sessions').set({ revoked_at: sql`now()` })
        .where('id', '=', f.previous.sessionId).where('id', '!=', claims.session_id).execute()
    }
    await tx.insertInto('sessions')
      .values({ id: claims.session_id, user_id: claims.sub, device_label: f.visitor.device })
      .onConflict((c) => c.column('id').doUpdateSet({ authenticated_at: sql`now()` })).execute()
    return !profile ? 'finish' : profile.status === 'suspended' ? 'suspended' : 'library'
  }).catch(async (e: unknown) => {
    await client.auth.signOut({ scope: 'local' })
    throw e
  })

  if (!next) {
    log({ event: 'security', action: 'link_refused', userId: claims.sub })
    if (identity) await client.auth.unlinkIdentity(identity)
    await client.auth.signOut({ scope: 'local' })
    throw new AppError('LINK_REQUIRED')
  }
  log({ event: 'security', action: 'signed_in', userId: claims.sub })
  return next
}

// Email and password ----------------------------------------------------------------

export async function signUp(email: string, password: string, visitor: Visitor): Promise<Next> {
  await beforeSending(email, visitor)
  const { data } = check(await throwawayClient(visitor.ip).auth.signUp({ email, password }))
  // Supabase hides that the address is taken by returning no identities. We tell the owner by email only.
  if (data.user && !data.user.identities?.length) {
    sendMail({
      to: email,
      subject: 'You already have an account',
      text: `Someone tried to create an account with this email, and one already exists.\n\nSign in: ${webEnv().APP_ORIGIN}/sign-in\nReset your password: ${webEnv().APP_ORIGIN}/reset-password\n\nIf this wasn't you, you can ignore this email.`,
    }).catch((e: unknown) => log({ event: 'error', error: describeError(e) }))
  }
  return 'code'
}

export async function signIn(client: SupabaseClient, email: string, password: string, visitor: Visitor): Promise<Next> {
  await checkLimit('signInIp', visitor.ip)
  await checkLimit('signInAccount', email)
  const { data, error } = await client.auth.signInWithPassword({ email, password })
  if (error?.code === 'email_not_confirmed') {
    // The password was right, so this reveals nothing new.
    await refund('signInIp', visitor.ip)
    await sendCode({ purpose: 'sign_up', email }, visitor)
    return 'code'
  }
  if (error) {
    const known = translate(error)
    if (known instanceof AppError) throw known
    log({ event: 'security', action: 'wrong_password' })
    throw new AppError('WRONG_DETAILS')
  }
  await Promise.all([refund('signInIp', visitor.ip), clear('signInAccount', email)])
  return finishSignIn(client, data.session, { provider: 'email', visitor }).catch((e: unknown) => {
    // Password sign-in was removed from this account, so answer as for any wrong password.
    if (e instanceof AppError && e.code === 'LINK_REQUIRED') throw new AppError('WRONG_DETAILS')
    throw e
  })
}

export async function startReset(email: string, visitor: Visitor): Promise<void> {
  await beforeSending(email, visitor)
  check(await throwawayClient(visitor.ip).auth.resetPasswordForEmail(email))
}

/** Sets a new password and ends every other session (FR6). */
export async function updatePassword(client: SupabaseClient, user: CurrentUser, password: string): Promise<void> {
  requireRecentSignIn(user)
  await setPassword(client, password)
  await endSessions(client, user, 'others')
}

async function setPassword(client: SupabaseClient, password: string): Promise<void> {
  const { error } = await client.auth.updateUser({ password })
  if (error?.code === 'insufficient_aal') throw new AppError('SECOND_FACTOR_REQUIRED')
  if (error && error.code !== 'same_password') throw translate(error)
}

// Codes by purpose ---------------------------------------------------------------------

export async function sendCode(
  to: { purpose: 'sign_up'; email: string } | { purpose: 'phone'; phone: string }, visitor: Visitor,
): Promise<void> {
  const auth = throwawayClient(visitor.ip).auth
  if (to.purpose === 'sign_up') {
    await beforeSending(to.email, visitor)
    check(await auth.resend({ type: 'signup', email: to.email }))
  } else {
    await assertSmsPossible(to.phone)
    await beforeSending(to.phone, visitor)
    check(await auth.signInWithOtp({ phone: to.phone }))
  }
}

export async function verifySignUp(
  client: SupabaseClient, email: string, token: string, password: string | undefined, visitor: Visitor,
): Promise<Next> {
  const session = await verify(email, () => client.auth.verifyOtp({ email, token, type: 'signup' }))
  // Someone else may have started a sign-up with this address and their own password. The person holding
  // the code decides, so set the password they typed, or a random one until they choose.
  await setPassword(client, password ?? randomBytes(32).toString('base64url'))
  const next = await finishSignIn(client, session, { provider: 'email', visitor, accepted: true })
  return password ? next : 'new_password'
}

export async function verifyPhone(client: SupabaseClient, phone: string, token: string, visitor: Visitor): Promise<Next> {
  const session = await verify(phone, () => client.auth.verifyOtp({ phone, token, type: 'sms' }))
  return finishSignIn(client, session, { provider: 'phone', visitor })
}

export async function verifyReset(client: SupabaseClient, email: string, token: string, visitor: Visitor): Promise<Next> {
  const session = await verify(email, () => client.auth.verifyOtp({ email, token, type: 'recovery' }))
  const next = await finishSignIn(client, session, { provider: 'email', visitor })
  return next === 'finish' ? next : 'new_password'
}

// Confirming it's you -----------------------------------------------------------------------

const contactOf = (user: CurrentUser) => user.email ?? user.phone

export async function sendConfirmCode(user: CurrentUser, visitor: Visitor): Promise<void> {
  const to = contactOf(user)
  if (!to) throw new AppError('INVALID_INPUT')
  if (!user.email) await assertSmsPossible(to)
  await beforeSending(to, visitor)
  const auth = throwawayClient(visitor.ip).auth
  check(await auth.signInWithOtp(user.email
    ? { email: user.email, options: { shouldCreateUser: false } }
    : { phone: user.phone!, options: { shouldCreateUser: false } }))
}

export async function confirmWithCode(user: CurrentUser, token: string, visitor: Visitor): Promise<void> {
  const to = contactOf(user)
  if (!to) throw new AppError('INVALID_INPUT')
  const { auth } = throwawayClient(visitor.ip)
  await verify(to, () => auth.verifyOtp(user.email
    ? { email: user.email, token, type: 'email' } : { phone: user.phone!, token, type: 'sms' }))
  await auth.signOut({ scope: 'local' })
  await markConfirmed(user)
}

export async function confirmWithPassword(user: CurrentUser, password: string, visitor: Visitor): Promise<void> {
  if (!user.email) throw new AppError('WRONG_DETAILS')
  await checkLimit('signInAccount', user.email)
  const { auth } = throwawayClient(visitor.ip)
  const { data, error } = await auth.signInWithPassword({ email: user.email, password })
  if (error || data.user.id !== user.id) throw new AppError('WRONG_DETAILS')
  await auth.signOut({ scope: 'local' })
  await clear('signInAccount', user.email)
  await markConfirmed(user)
}

const markConfirmed = (user: CurrentUser) => asUser(user, (tx) =>
  tx.updateTable('sessions').set({ authenticated_at: sql`now()` }).where('id', '=', user.sessionId).execute())

// Facebook and Apple ------------------------------------------------------------------------------

export async function startSocial(
  client: SupabaseClient, provider: 'facebook' | 'apple', linkTo: CurrentUser | null,
): Promise<string> {
  if (!webEnv().SOCIAL_PROVIDERS.includes(provider)) throw new AppError('INVALID_INPUT')
  const options = {
    redirectTo: callback(provider), skipBrowserRedirect: true,
    scopes: provider === 'facebook' ? 'public_profile email' : 'name email',
  }
  if (linkTo) requireRecentSignIn(linkTo)
  const { data } = check(linkTo
    ? await client.auth.linkIdentity({ provider, options })
    : await client.auth.signInWithOAuth({ provider, options }))
  if (!data.url) throw new AppError('UNAVAILABLE')
  return data.url
}

export async function finishSocial(
  client: SupabaseClient, code: string, provider: 'facebook' | 'apple', previous: CurrentUser | null, visitor: Visitor,
): Promise<Next> {
  const { data } = check(await client.auth.exchangeCodeForSession(code))
  return finishSignIn(client, data.session!, { provider, visitor, previous })
}

// Finishing an account -------------------------------------------------------------------------------

export async function finishAccount(user: CurrentUser): Promise<void> {
  if (!user.email && !user.phone) {
    throw new AppError('INVALID_INPUT', { fields: { contact: 'Add an email or mobile number first.' } })
  }
  await asUser(user, (tx) => openProfile(tx, user.id, ''))
}

// Contact details -----------------------------------------------------------------------------------

type Contact = { email: string } | { phone: string }

/** Sends a code to the new address or number. The old one stays until the code is accepted (FR34). */
export async function startContactChange(
  client: SupabaseClient, user: CurrentUser, contact: Contact, visitor: Visitor,
): Promise<void> {
  requireRecentSignIn(user)
  const address = 'email' in contact ? contact.email : contact.phone
  if ('phone' in contact) await assertSmsPossible(contact.phone)
  await beforeSending(address, visitor)
  const { error } = await client.auth.updateUser(contact)
  // Taken by someone else: answer as usual, so the form does not reveal who has an account.
  if (error?.code === 'email_exists' || error?.code === 'phone_exists') return
  if (error?.code === 'insufficient_aal') throw new AppError('SECOND_FACTOR_REQUIRED')
  if (error) throw translate(error)
}

export async function verifyContact(
  client: SupabaseClient, user: CurrentUser, contact: Contact, token: string,
): Promise<void> {
  const address = 'email' in contact ? contact.email : contact.phone
  const session = await verify(address, () => client.auth.verifyOtp('email' in contact
    ? { email: contact.email, token, type: 'email_change' }
    : { phone: contact.phone, token, type: 'phone_change' }))
  const claims = await readClaims(client, session.access_token)
  if (claims?.sub !== user.id) {
    await client.auth.signOut({ scope: 'local' })
    throw new AppError('CODE_WRONG')
  }
  await asUser(user, async (tx) => {
    // Supabase may start a new session with the change. It replaces the current one.
    if (claims.session_id !== user.sessionId) {
      const old = await tx.updateTable('sessions').set({ revoked_at: sql`now()` })
        .where('id', '=', user.sessionId).returning('device_label').executeTakeFirst()
      await tx.insertInto('sessions')
        .values({ id: claims.session_id, user_id: user.id, device_label: old?.device_label ?? '' }).execute()
    }
    if ('phone' in contact) {
      await tx.insertInto('sign_in_methods').values({ user_id: user.id, provider: 'phone', provider_user_id: user.id })
        .onConflict((c) => c.columns(['user_id', 'provider']).doNothing()).execute()
    }
  })
}

// Sign-in methods ----------------------------------------------------------------------------------------

export async function addPassword(client: SupabaseClient, user: CurrentUser, password: string): Promise<void> {
  requireRecentSignIn(user)
  if (!user.email) throw new AppError('INVALID_INPUT', { fields: { email: 'Add and verify an email first.' } })
  await setPassword(client, password)
  await asUser(user, (tx) => tx.insertInto('sign_in_methods')
    .values({ user_id: user.id, provider: 'email', provider_user_id: user.id })
    .onConflict((c) => c.columns(['user_id', 'provider']).doNothing()).execute())
}

export async function removeMethod(client: SupabaseClient, user: CurrentUser, id: string): Promise<void> {
  requireRecentSignIn(user)
  const provider = await asUser(user, async (tx) => {
    // Lock the list, so two removals at once cannot both think another method is left.
    await sql`select pg_advisory_xact_lock(hashtext(${user.id}))`.execute(tx)
    const methods = await tx.selectFrom('sign_in_methods').select(['id', 'provider']).execute()
    const target = methods.find((m) => m.id === id)
    if (!target) throw new AppError('NOT_FOUND')
    if (methods.length < 2) throw new AppError('LAST_METHOD')
    await tx.deleteFrom('sign_in_methods').where('id', '=', id).execute()
    return target.provider
  })
  log({ event: 'security', action: 'method_removed', userId: user.id })
  if (provider !== 'facebook' && provider !== 'apple') return
  // Our list already refuses the method. Removing it at Supabase as well lets the person link it again.
  const { data } = await client.auth.getUserIdentities()
  const identity = data?.identities.find((i) => i.provider === provider)
  if (identity) {
    const { error } = await client.auth.unlinkIdentity(identity)
    if (error) log({ event: 'error', action: 'unlink', userId: user.id, error: describeError(error) })
  }
}

// Ending sessions --------------------------------------------------------------------------------------------

export async function endSessions(client: SupabaseClient, user: CurrentUser, which: 'this' | 'others' | 'all'): Promise<void> {
  await asUser(user, (tx) => tx.updateTable('sessions').set({ revoked_at: sql`now()` })
    .where('revoked_at', 'is', null)
    .$if(which === 'this', (q) => q.where('id', '=', user.sessionId))
    .$if(which === 'others', (q) => q.where('id', '!=', user.sessionId)).execute())
  await client.auth.signOut({ scope: which === 'this' ? 'local' : which === 'others' ? 'others' : 'global' })
}

export async function endSession(user: CurrentUser, id: string): Promise<void> {
  const row = await asUser(user, (tx) => tx.updateTable('sessions').set({ revoked_at: sql`now()` })
    .where('id', '=', id).where('revoked_at', 'is', null).returning('id').executeTakeFirst())
  if (!row) throw new AppError('NOT_FOUND')
}

// Admin second factor ----------------------------------------------------------------------------------------------

export interface MfaSetup { factorId: string; qr: string | null; secret: string | null }

/** Returns the admin's existing authenticator, or starts setting one up. */
export async function startMfa(client: SupabaseClient): Promise<MfaSetup> {
  const { data } = check(await client.auth.mfa.listFactors())
  const ready = data!.totp[0]
  if (ready) return { factorId: ready.id, qr: null, secret: null }
  for (const f of data!.all) await client.auth.mfa.unenroll({ factorId: f.id })
  const made = check(await client.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Authenticator' }))
  return { factorId: made.data!.id, qr: made.data!.totp.qr_code, secret: made.data!.totp.secret }
}

export async function verifyMfa(client: SupabaseClient, user: CurrentUser, factorId: string, code: string): Promise<void> {
  const key = `mfa:${user.id}`
  const used = await count('wrongCode', key)
  if (used.count > RULES.wrongCode.max) throw new AppError('RATE_LIMITED', { retryAt: used.until })
  const { error } = await client.auth.mfa.challengeAndVerify({ factorId, code })
  if (error) {
    log({ event: 'security', action: 'wrong_second_factor', userId: user.id })
    throw new AppError('CODE_WRONG')
  }
  await clear('wrongCode', key)
  await asUser(user, (tx) => tx.updateTable('sessions')
    .set({ admin_active_at: sql`now()`, authenticated_at: sql`now()` }).where('id', '=', user.sessionId).execute())
}
