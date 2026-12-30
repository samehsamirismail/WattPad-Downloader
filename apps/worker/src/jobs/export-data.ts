import { strToU8, zipSync, type Zippable } from 'fflate'
import { safeFileName } from '@app/core/conversions'
import { db, sql } from '@app/core/db'
import { sharedEnv } from '@app/core/env'
import { finishJob, type Job } from '@app/core/jobs'
import { sendMail } from '@app/core/mail'
import { getFile, putFile } from '@app/core/storage'
import { FILE_DAYS } from '@app/shared/limits'
import { escape } from '../book.ts'

/** A zip with the account data as JSON and each story as HTML (FR35). */
export async function exportData(job: Job, signal: AbortSignal): Promise<void> {
  const user = job.owner_id
  const [profile, methods, sessions, consents, conversions, stories, contact] = await Promise.all([
    db().selectFrom('profiles').select(['display_name', 'status', 'role', 'created_at']).where('user_id', '=', user).executeTakeFirst(),
    db().selectFrom('sign_in_methods').select(['provider', 'created_at']).where('user_id', '=', user).execute(),
    db().selectFrom('sessions').select(['device_label', 'created_at', 'last_active_at', 'revoked_at']).where('user_id', '=', user).execute(),
    db().selectFrom('consents').select(['kind', 'wording_version', 'accepted_at']).where('user_id', '=', user).execute(),
    db().selectFrom('jobs').select(['story_id', 'params', 'status', 'created_at', 'expires_at'])
      .where('owner_id', '=', user).where('kind', '=', 'convert').execute(),
    db().selectFrom('stories').selectAll().where('owner_id', '=', user).orderBy('created_at').execute(),
    sql<{ email: string | null; phone: string | null }>`select * from app.user_contact(${user})`.execute(db()),
  ])
  const { email = null, phone = null } = contact.rows[0] ?? {}

  const zip: Zippable = {
    'account.json': strToU8(JSON.stringify({
      userId: user, email, phone, profile, signInMethods: methods, sessions, consents, conversions,
      stories: stories.map(({ cover_path, owner_id, ...s }) => ({ ...s, has_cover: Boolean(cover_path) })),  
    }, null, 2)),
  }
  for (const [i, s] of stories.entries()) {
    signal.throwIfAborted()
    const chapters = await db().selectFrom('chapters').select(['title', 'html']).where('story_id', '=', s.id).orderBy('position').execute()
    const name = `stories/${String(i + 1).padStart(3, '0')}-${safeFileName(s.title)}`
    zip[`${name}.html`] = strToU8(`<!doctype html><html lang="${s.language}" dir="${s.language === 'ar' ? 'rtl' : 'ltr'}"><meta charset="utf-8"><title>${escape(s.title)}</title>
<h1>${escape(s.title)}</h1><p>${escape(s.author_name)}</p>
${chapters.map((c) => `<section><h1>${escape(c.title)}</h1>${c.html}</section>`).join('\n')}</html>`)
    if (s.cover_path) zip[`${name}.jpg`] = await getFile(s.cover_path)
  }
  const data = zipSync(zip)
  const path = `exports/${user}/${job.id}.zip`
  await putFile(path, data, 'application/zip')
  if ((await finishJob(job, { path, size: data.length, days: FILE_DAYS })) && email) {
    await sendMail({
      to: email, subject: 'Your data is ready',
      text: `The copy of your data is ready. Sign in and download it from account settings:\n${sharedEnv().APP_ORIGIN}/account\n\nThe file is deleted after ${FILE_DAYS} days.`,
    }).catch(() => {}) // the file is in account settings either way
  }
}
