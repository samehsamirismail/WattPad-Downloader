/** SEC1 and SEC11: the files a browser downloads must hold no secret and no source map. Run after `pnpm build`. */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = 'apps/web/.next/static'
if (!existsSync(root)) throw new Error('Run `pnpm build` first.')
const NAMES = ['SUPABASE_SECRET_KEY', 'DATABASE_URL', 'LINK_SIGNING_KEY', 'HASH_KEY', 'TOKEN_ENCRYPTION_KEY', 'RESEND_API_KEY', 'SMS_HOOK_SECRET', 'APPLE_PRIVATE_KEY']
const PATTERNS = [/sb_secret_\w+/, /postgres(ql)?:\/\//, /-----BEGIN [A-Z ]*PRIVATE KEY/, /whsec_/, /\bre_[A-Za-z0-9]{16,}/, /\bAKIA[0-9A-Z]{16}\b/]
// When a .env file is here, its real values are looked for too.
if (existsSync('.env')) process.loadEnvFile('.env')
const values = NAMES.map((n) => process.env[n]).filter((v): v is string => Boolean(v && v.length > 8))

const problems: string[] = []
for (const file of readdirSync(root, { recursive: true, withFileTypes: true }).filter((f) => f.isFile())) {
  const path = join(file.parentPath, file.name)
  if (file.name.endsWith('.map')) problems.push(`${path}: source map`)
  if (!/\.(js|css|json|html)$/.test(file.name)) continue
  const text = readFileSync(path, 'utf8')
  for (const n of NAMES) if (text.includes(n)) problems.push(`${path}: mentions ${n}`)
  for (const p of PATTERNS) if (p.test(text)) problems.push(`${path}: matches ${p}`)
  if (values.some((v) => text.includes(v))) problems.push(`${path}: contains a value from .env`)
}
if (problems.length) { console.error(problems.join('\n')); process.exit(1) }
console.log('No secrets or source maps in the browser files.')
