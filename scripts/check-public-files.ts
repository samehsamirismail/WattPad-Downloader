/** SEC13: everything in apps/web/public can be read by anyone, so only plain site files may be there. */
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const ALLOWED = /\.(svg|png|ico|webp|woff2|txt|webmanifest)$|^\.gitkeep$/
const root = 'apps/web/public'
const files = existsSync(root) ? readdirSync(root, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()) : []
const wrong = files.filter((f) => !ALLOWED.test(f.name)).map((f) => join(f.parentPath, f.name))
if (wrong.length) { console.error(`These files must not be public:\n${wrong.join('\n')}`); process.exit(1) }
console.log(`${files.length} public files, all of an allowed type.`)
