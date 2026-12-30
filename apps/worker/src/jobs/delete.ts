import { sign } from 'node:crypto'
import { decrypt } from '@app/core/crypto'
import { db } from '@app/core/db'
import { sharedEnv } from '@app/core/env'
import { finishJob, type Job } from '@app/core/jobs'
import { foldersFor, removeFiles, removeFolder } from '@app/core/storage'
import { adminClient } from '@app/core/supabase'

export async function deleteStoredFiles(job: Job): Promise<void> {
  const { folders = [], paths = [] } = job.params as { folders?: string[]; paths?: string[] }
  if (paths.length) await removeFiles(paths)
  for (const folder of folders) await removeFolder(folder)
  await finishJob(job)
}

/** Removes everything about a user (ARCHITECTURE 14.3). Each step can safely run again after a failure. */
export async function deleteAccount(job: Job): Promise<void> {
  const user = job.owner_id
  const apple = await db().selectFrom('sign_in_methods').select('apple_token_encrypted')
    .where('user_id', '=', user).where('provider', '=', 'apple').executeTakeFirst()
  if (apple?.apple_token_encrypted) {
    await revokeAppleToken(decrypt(sharedEnv().TOKEN_ENCRYPTION_KEY, apple.apple_token_encrypted))
  }
  await db().insertInto('deleted_users').values({ user_id: user }).onConflict((c) => c.doNothing()).execute()
  await deleteUser(user)
  // Files last: a conversion that was still running can no longer finish and deletes its own file.
  await db().deleteFrom('jobs').where('owner_id', '=', user).where('id', '!=', job.id).execute()
  for (const folder of foldersFor(user)) await removeFolder(folder)
  await db().deleteFrom('jobs').where('id', '=', job.id).execute()
}

/** Foreign keys remove the profile, sessions, stories and chapters with the user. */
export async function deleteUser(id: string): Promise<void> {
  const { error } = await adminClient().auth.admin.deleteUser(id)
  if (error && error.status !== 404) throw error
}

/** Apple asks apps to revoke their token when an account is deleted (TN3194). */
async function revokeAppleToken(token: string): Promise<void> {
  const { APPLE_TEAM_ID, APPLE_KEY_ID, APPLE_PRIVATE_KEY, APPLE_CLIENT_ID } = sharedEnv()
  if (!APPLE_TEAM_ID || !APPLE_KEY_ID || !APPLE_PRIVATE_KEY || !APPLE_CLIENT_ID) throw new Error('Apple settings are missing')
  const now = Math.floor(Date.now() / 1000)
  const part = (x: object) => Buffer.from(JSON.stringify(x)).toString('base64url')
  const body = `${part({ alg: 'ES256', kid: APPLE_KEY_ID })}.${part({
    iss: APPLE_TEAM_ID, iat: now, exp: now + 300, aud: 'https://appleid.apple.com', sub: APPLE_CLIENT_ID,
  })}`
  const signature = sign('sha256', Buffer.from(body), {
    key: APPLE_PRIVATE_KEY.replaceAll('\\n', '\n'), dsaEncoding: 'ieee-p1363',
  }).toString('base64url')
  const res = await fetch('https://appleid.apple.com/auth/revoke', {
    method: 'POST', signal: AbortSignal.timeout(10_000),
    body: new URLSearchParams({
      client_id: APPLE_CLIENT_ID, client_secret: `${body}.${signature}`, token, token_type_hint: 'refresh_token',
    }),
  })
  if (!res.ok) throw new Error(`Apple answered ${res.status}`)
}
