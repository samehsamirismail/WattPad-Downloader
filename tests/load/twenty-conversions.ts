/** NFR2 and NFR4: 20 conversions of 100,000 words, started together, all finished within 60 seconds. */
import { finished, Visitor } from '../support/client.ts'

const JOBS = 20, CHAPTERS = 20, WORDS = 5000, LIMIT_SECONDS = 60
const words = { en: 'the lantern moved slowly over quiet water while Mira counted every boat'.split(' '), ar: 'كانت السفينة تبحر ببطء فوق الماء الهادئ بينما تعد ليلى كل قارب بعيد'.split(' ') }
const chapter = (lang: 'en' | 'ar') => {
  const all = Array.from({ length: WORDS }, (_, i) => words[lang][(i * 7 + (i >> 3)) % words[lang].length])
  return Array.from({ length: WORDS / 50 }, (_, p) => `<p>${all.slice(p * 50, p * 50 + 50).join(' ')}.</p>`).join('')
}

console.log(`Preparing ${JOBS} stories of ${CHAPTERS * WORDS} words.`)
const ready = await Promise.all(Array.from({ length: JOBS }, async (_, i) => {
  const language = i % 2 ? 'ar' : 'en'
  const v = await new Visitor().signUp()
  const s = await v.story({ language, title: `Zebrafish ${i}` })
  const html = chapter(language)
  for (let c = 1; c <= CHAPTERS; c++) await v.chapter(s.id, `Chapter ${c}`, html)
  return { v, id: s.id, format: i % 4 < 2 ? 'pdf' : 'epub' }
}))

const start = performance.now()
const results = await Promise.all(ready.map(async ({ v, id, format }) => {
  const options = { format }
  const job = await v.ok('POST', `/stories/${id}/conversions`, options)
  const done = await finished(v, job.id)
  return { format, status: done.status, seconds: (performance.now() - start) / 1000 }
}))
const slowest = Math.max(...results.map((r) => r.seconds))
console.table(results.map((r) => ({ ...r, seconds: r.seconds.toFixed(1) })))
console.log(`Slowest: ${slowest.toFixed(1)} s. Limit: ${LIMIT_SECONDS} s.`)
if (slowest > LIMIT_SECONDS || results.some((r) => r.status !== 'ready')) process.exitCode = 1
