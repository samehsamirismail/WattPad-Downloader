/** `pnpm run setup`: starts the local Supabase and writes .env and .env.worker for this computer only. */
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, writeFileSync } from 'node:fs'

const supabase = (...args: string[]) =>
  execFileSync('supabase', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], shell: process.platform === 'win32' })

console.log('Starting the local Supabase. The first start downloads its images and can take several minutes.')
supabase('start')
const { API_URL, SECRET_KEY } = JSON.parse(supabase('status', '--output', 'json')) as Record<string, string>
if (!API_URL || !SECRET_KEY) throw new Error('`supabase status` did not return the local address and key.')

const write = (file: string, values: Record<string, string>) => {
  if (existsSync(file)) return console.log(`${file} already exists, so it was left as it is.`)
  writeFileSync(file, Object.entries(values).map(([k, v]) => `${k}=${v}\n`).join(''), { mode: 0o600 })
  console.log(`Wrote ${file}`)
}
const key = () => randomBytes(32).toString('hex')
const database = (login: string) => `postgresql://${login}:local-only@127.0.0.1:54322/postgres`

write('.env', {
  APP_ENV: 'local',
  APP_ORIGIN: 'http://localhost:3000',
  DATABASE_URL: database('app_api'),
  SUPABASE_URL: API_URL,
  SUPABASE_SECRET_KEY: SECRET_KEY,
  OWNER_ALERT_EMAIL: 'owner@local.test',
  CONTACT_EMAIL: 'help@local.test',
  LINK_SIGNING_KEY: key(),
  HASH_KEY: key(),
  TOKEN_ENCRYPTION_KEY: key(),
  SMS_PROVIDER: 'test',
  // The same value as in supabase/config.jsonc. It protects nothing outside this computer.
  SMS_HOOK_SECRET: 'v1,whsec_bG9jYWwtb25seS1ub3QtYS1yZWFsLXNlY3JldC0wMDAw',
  SOCIAL_PROVIDERS: 'facebook',
  // Tests use this header to act as different visitors. A hosted site uses the header its host sets.
  CLIENT_IP_HEADER: 'x-test-ip',
  // Chromium refuses to use its sandbox as root, which is common in containers.
  ...(process.getuid?.() === 0 && { CHROMIUM_SANDBOX: 'off' }),
  ...(process.env.CHROMIUM_PATH && { CHROMIUM_PATH: process.env.CHROMIUM_PATH }),
})
// The worker signs in to the database with its own login. This file is read after .env and wins.
write('.env.worker', { DATABASE_URL: database('app_worker') })
console.log('\nNext: `pnpm dev`, then open http://localhost:3000. Emails and test texts arrive at http://localhost:54324.')
