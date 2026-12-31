import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const alias = { 'server-only': fileURLToPath(new URL('./tests/support/empty.ts', import.meta.url)) }
const project = (name: string, include: string[], extra: object = {}) =>
  ({ resolve: { alias }, test: { name, include, environment: 'node' as const, ...extra } })

export default defineConfig({
  test: {
    projects: [
      project('unit', ['tests/unit/**/*.test.ts']),
      project('files', ['tests/files/**/*.test.ts'], { testTimeout: 60_000, setupFiles: ['tests/support/files-env.ts'] }),
      // These two need `pnpm db:start`; `api` also needs the website running (see SETUP.md).
      project('db', ['tests/db/**/*.test.ts'], { setupFiles: ['tests/support/env.ts'], testTimeout: 30_000 }),
      project('api', ['tests/api/**/*.test.ts'], {
        setupFiles: ['tests/support/env.ts'], testTimeout: 60_000, hookTimeout: 60_000,
      }),
    ],
  },
})
