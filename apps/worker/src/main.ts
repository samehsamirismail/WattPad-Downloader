import { setTimeout as sleep } from 'node:timers/promises'
import { db, sql } from '@app/core/db'
import { EnvError, workerEnv } from '@app/core/env'
import { releaseJob } from '@app/core/jobs'
import { describeError, log } from '@app/core/log'
import { cleanup } from './jobs/cleanup.ts'
import { closeBrowser } from './pdf/browser.ts'
import { active, runNext } from './run.ts'

function readEnv() {
  try {
    return workerEnv()
  } catch (e) {
    process.stderr.write(`${e instanceof EnvError ? e.message : 'Could not read the environment'}\n`)
    process.exit(1)
  }
}

const { WORKER_SLOTS } = readEnv()
let stopping = false

async function repeat(name: string, everyMs: number, work: () => Promise<unknown>): Promise<void> {
  while (!stopping) {
    await work().catch((e: unknown) => log({ event: 'error', action: name, error: describeError(e) }))
    await sleep(everyMs, undefined, { ref: false })
  }
}

async function slot(): Promise<void> {
  while (!stopping) {
    const worked = await runNext().catch((e: unknown) => {
      log({ event: 'error', action: 'claim', error: describeError(e) })
      return false
    })
    if (!worked) await sleep(1000)
  }
}

log({ event: 'start', action: 'worker', count: WORKER_SLOTS })
void repeat('heartbeat', 30_000, () => db().updateTable('worker_status').set({ seen_at: sql`now()` }).execute())
void repeat('cleanup', 10 * 60_000, cleanup)
const slots = Promise.all(Array.from({ length: WORKER_SLOTS }, slot))

async function stop(): Promise<void> {
  if (stopping) return
  stopping = true
  await Promise.race([slots, sleep(25_000)])
  await Promise.allSettled([...active].map(releaseJob))
  await closeBrowser().catch(() => {})
  log({ event: 'stop', action: 'worker' })
  process.exit(0)
}
process.on('SIGTERM', () => void stop())
process.on('SIGINT', () => void stop())
