import 'server-only'
import { Kysely, PostgresDialect, sql, type Transaction } from 'kysely'
import pg from 'pg'
import type { DB } from './db/types.ts'
import { sharedEnv } from './env.ts'
import { fromDatabase } from './errors.ts'
import { describeError, log } from './log.ts'

export type Tx = Transaction<DB>
export type { DB }
export { sql }

// Counts fit in a normal number here, so read bigint as one.
pg.types.setTypeParser(20, Number)

let instance: Kysely<DB> | undefined
export function db(): Kysely<DB> {
  if (!instance) {
    const env = sharedEnv()
    const pool = new pg.Pool({
      connectionString: env.DATABASE_URL,
      max: 10,
      connectionTimeoutMillis: 10_000,
      statement_timeout: 30_000,
      ssl: env.DATABASE_CA_CERT
        ? { ca: env.DATABASE_CA_CERT.replaceAll('\\n', '\n'), rejectUnauthorized: true }
        : false,
    })
    pool.on('error', (e) => log({ event: 'error', error: describeError(e) }))
    instance = new Kysely<DB>({ dialect: new PostgresDialect({ pool }) }).withSchema('app')
  }
  return instance
}

export interface Actor { id: string; aal: string }

/** One transaction with the current user set, which the row-level policies read (ARCHITECTURE 9.2). */
export async function asUser<T>(user: Actor, work: (tx: Tx) => Promise<T>): Promise<T> {
  try {
    return await db().transaction().execute(async (tx) => {
      await sql`select set_config('app.user_id', ${user.id}, true), set_config('app.aal', ${user.aal}, true)`.execute(tx)
      return work(tx)
    })
  } catch (e) {
    throw fromDatabase(e)
  }
}
