import { writeFileSync } from 'node:fs'
import { tokensToCss } from '../packages/shared/src/tokens.ts'

writeFileSync(new URL('../apps/web/app/tokens.css', import.meta.url), tokensToCss())
