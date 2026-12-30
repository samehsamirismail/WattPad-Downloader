import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import type { StoredProposal } from '@app/core/imports'
import { ContentError } from '../errors.ts'

const CHILD = fileURLToPath(new URL('./child.ts', import.meta.url))

/** Reads an untrusted file in a separate process. A crash or a hang there cannot affect the worker. */
export function readInChild(bytes: Buffer, type: string, language: string, signal: AbortSignal): Promise<StoredProposal> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath,
      ['--max-old-space-size=512', '--permission', '--allow-fs-read=*', '--no-warnings', CHILD, type, language],
      { env: {}, stdio: ['pipe', 'pipe', 'ignore'], signal, killSignal: 'SIGKILL' })
    const out: Buffer[] = []
    child.stdout.on('data', (d: Buffer) => out.push(d))
    child.stdin.on('error', () => {}) // the child may stop reading early
    child.on('error', reject)
    child.on('close', (code) => {
      if (code !== 0) return reject(signal.aborted ? signal.reason : new ContentError('UNREADABLE_FILE'))
      const answer = JSON.parse(Buffer.concat(out).toString()) as
        { proposal?: StoredProposal; code?: 'UNREADABLE_FILE' | 'NO_TEXT_FOUND' }
      if (answer.proposal) resolve(answer.proposal)
      else reject(new ContentError(answer.code ?? 'UNREADABLE_FILE'))
    })
    child.stdin.end(bytes)
  })
}
