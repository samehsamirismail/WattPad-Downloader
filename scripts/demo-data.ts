/**
 * `pnpm demo`: fills the LOCAL database with sample accounts, stories, files and a misuse report.
 * All names and text are invented. It can run again: sample accounts that exist are deleted first.
 */
import pg from 'pg'
import { asUser, db } from '../packages/core/src/db.ts'
import { sharedEnv } from '../packages/core/src/env.ts'
import { startConversion } from '../packages/core/src/conversions.ts'
import { createChapter } from '../packages/core/src/chapters.ts'
import { createStory } from '../packages/core/src/stories.ts'
import { adminClient } from '../packages/core/src/supabase.ts'
import { WORDING } from '../packages/shared/src/limits.ts'

const { APP_ENV, SUPABASE_URL } = sharedEnv()
if (APP_ENV !== 'local' || !['127.0.0.1', 'localhost'].includes(new URL(SUPABASE_URL).hostname)) {
  throw new Error('Sample data is for the local database only.')
}
const PASSWORD = 'sample password for local use'
const auth = adminClient().auth.admin
const owner = new pg.Client({ connectionString: 'postgresql://postgres:postgres@127.0.0.1:54322/postgres' })
await owner.connect()

async function account(email: string, name: string) {
  const old = await owner.query('select id from auth.users where email = $1', [email])
  for (const { id } of old.rows as { id: string }[]) await auth.deleteUser(id)
  const { data, error } = await auth.createUser({ email, password: PASSWORD, email_confirm: true })
  if (error) throw error
  const user = { id: data.user.id, aal: 'aal1' }
  await asUser(user, async (tx) => {
    await tx.insertInto('profiles').values({ user_id: user.id, display_name: name }).execute()
    await tx.insertInto('consents').values((['age', 'terms', 'privacy'] as const)
      .map((kind) => ({ user_id: user.id, kind, wording_version: WORDING[kind].version }))).execute()
    await tx.insertInto('sign_in_methods').values({ user_id: user.id, provider: 'email', provider_user_id: user.id }).execute()
  })
  return user
}
const html = (text: string) => text.trim().split(/\n\s*\n/).map((p) => (p.trim() === '***' ? '<hr>' : `<p>${p.trim()}</p>`)).join('')

const LIGHTHOUSE: [string, string][] = [
  ['The last boat', `The last boat left at four, and nobody waved.

Mara counted the steps up to the lamp room, as she did every evening. There were always two hundred and twelve. Tonight she counted two hundred and thirteen.

She went back down and counted again. <em>Two hundred and twelve.</em> The extra step had gone, and it had left a wet footprint on the landing.

***

By morning the footprint was dry. Mara drew around it with chalk and went to look for the logbook.`],
  ['Salt on the stairs', `Her aunt had kept the logbook for thirty-one years and had never once written about the stairs.

There were pages about oil and glass, about gulls, about a cook who left in the middle of soup. On the inside of the back cover, in small letters, someone had written: <strong>Do not answer it before midnight.</strong>

Mara read the line twice. Then she looked at the clock, which said ten past nine, and heard a knock from below the lowest step.`],
  ['A light in fog', `Fog came in on the third day and took the island one piece at a time. First the jetty, then the goats, then the path.

Mara lit the lamp early. The beam went out over the water, stopped, and came back as if it had touched a wall.

"Who is there?" she said, and at once wished she had waited for midnight.`],
  ['What the storm left', `After the storm there was a door on the beach. It stood upright in the sand, with its frame and a brass handle, and there was no house behind it.

Mara walked around it three times. On one side it was painted blue. On the other side it was the inside of her own front door, with her own coat on the hook.`],
]
const SEA: [string, string][] = [
  ['آخر قارب', `غادر آخر قارب عند الرابعة، ولم يلوّح أحد.

عدّت مرام درجات البرج كما تفعل كل مساء. كانت دائمًا مئتين واثنتي عشرة درجة، لكنها عدّت الليلة درجة إضافية.

***

في الصباح جفّ أثر القدم. رسمت مرام خطًا حوله بالطباشير، ثم ذهبت تبحث عن دفتر المنارة.`],
  ['ملح على الدرج', `احتفظت خالتها بالدفتر إحدى وثلاثين سنة، ولم تكتب فيه كلمة واحدة عن الدرج.

وفي آخر صفحة وجدت سطرًا بخط صغير: <strong>لا تجيبي قبل منتصف الليل.</strong>`],
  ['ضوء في الضباب', `جاء الضباب في اليوم الثالث وأخذ الجزيرة قطعة بعد قطعة. الرصيف أولًا، ثم الماعز، ثم الطريق.

أشعلت مرام المصباح مبكرًا، فذهب الضوء فوق الماء وعاد كأنه لمس جدارًا.`],
]
const story = (title: string, authorName: string, language: 'en' | 'ar' = 'en', description = '') =>
  ({ title, authorName, language, description, referenceUrl: '', rights: 'author' as const })

const writer = await account('writer@local.test', 'Nora Hale')
for (const title of ['Paper Boats', 'The Clockmaker of Rue Nine', 'Winter Orchard', 'Letters to a Quiet House']) {
  const s = await createStory(writer, story(title, 'Nora Hale'))
  await createChapter(writer, s.id, 'Chapter 1', html('The first page of this sample is short on purpose.'))
}
const arabic = await createStory(writer, story('حارسة البحر', 'سلمى نور', 'ar', 'قصة قصيرة كُتبت لتجربة هذا البرنامج.'))
for (const [title, text] of SEA) await createChapter(writer, arabic.id, title, html(text))
await startConversion(writer, arabic.id, { format: 'epub' })
const english = await createStory(writer, story('The Lighthouse Keeper', 'Nora Hale', 'en', 'A short story written to try out this product.'))
for (const [title, text] of LIGHTHOUSE) await createChapter(writer, english.id, title, html(text))
await startConversion(writer, english.id, { format: 'epub' })
await startConversion(writer, english.id, { format: 'pdf', page: 'A5', size: 'medium' })

const admin = await account('admin@local.test', 'Sample Admin')
await owner.query('select app.grant_admin($1, true, $2)', [admin.id, 'sample data'])
await db().insertInto('reports').values({
  reference: `DEMO-${Date.now().toString(36).toUpperCase()}`, reporter_name: 'Samir Example', reporter_email: 'reporter@local.test',
  description: 'My story "Paper Boats" was published on my own site last year. I think a copy of it was added here without my permission.',
}).execute()

await owner.end()
await db().destroy()
console.log(`Sample accounts, both with the password "${PASSWORD}":
  writer@local.test  six stories, one of them in Arabic. The worker makes three files once it runs.
  admin@local.test   opens /admin/reports. The first visit asks you to set up an authenticator app.`)
