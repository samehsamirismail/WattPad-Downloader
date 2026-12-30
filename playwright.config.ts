import { defineConfig } from '@playwright/test'

if (!process.env.CI) try { process.loadEnvFile('.env') } catch { /* only CHROMIUM_PATH is read from it */ }
// Chromium needs a UTF-8 locale to name a downloaded file in Arabic.
process.env.LC_ALL = 'C.UTF-8'
const executablePath = process.env.CHROMIUM_PATH
const root = process.getuid?.() === 0

/** Needs `pnpm db:start` and the site and worker running (see SETUP.md). */
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: 3,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  use: {
    baseURL: process.env.APP_ORIGIN ?? 'http://localhost:3000',
    actionTimeout: 10_000,
    launchOptions: { ...(executablePath && { executablePath }), ...(root && { args: ['--no-sandbox'] }) },
  },
  projects: [
    { name: 'wide', use: { viewport: { width: 1280, height: 850 } } },
    { name: 'phone', use: { viewport: { width: 320, height: 700 }, hasTouch: true } },
  ],
})
