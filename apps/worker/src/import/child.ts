/** Runs in its own process with no environment, limited memory and no write access (ARCHITECTURE 6.2). */
import { buffer } from 'node:stream/consumers'
import { readSource, ReadError } from './read.ts'

const [type, language] = process.argv.slice(2) as ['docx' | 'txt' | 'html', 'en' | 'ar']
try {
  const proposal = await readSource(await buffer(process.stdin), type, language)
  process.stdout.write(JSON.stringify({ proposal }))
} catch (e) {
  if (!(e instanceof ReadError)) throw e
  process.stdout.write(JSON.stringify({ code: e.code }))
}
