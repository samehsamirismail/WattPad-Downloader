import { chromium, type Browser, type Page } from 'playwright-core'
import { workerEnv } from '@app/core/env'

let browser: Promise<Browser> | undefined

function launch(): Promise<Browser> {
  const { CHROMIUM_PATH, CHROMIUM_SANDBOX } = workerEnv()
  return chromium.launch({
    // An empty environment, so the browser cannot see a secret.
    env: {},
    chromiumSandbox: CHROMIUM_SANDBOX === 'on',
    ...(CHROMIUM_PATH && { executablePath: CHROMIUM_PATH }),
  })
}

async function getBrowser(): Promise<Browser> {
  const current = await browser?.catch(() => undefined)
  if (current?.isConnected()) return current
  return (browser = launch())
}

/** Opens one page in a new context with no scripts and no network (ARCHITECTURE 11.4). */
export async function withPage<T>(html: string, size: { width: number; height: number }, signal: AbortSignal, work: (page: Page) => Promise<T>): Promise<T> {
  const context = await (await getBrowser()).newContext({ javaScriptEnabled: false, offline: true, viewport: size, serviceWorkers: 'block' })
  const stop = () => void context.close().catch(() => {})
  signal.addEventListener('abort', stop, { once: true })
  try {
    signal.throwIfAborted()
    await context.route('**/*', (route) => route.abort())
    const page = await context.newPage()
    page.setDefaultTimeout(0) // the job's own time limit applies
    await page.setContent(html, { waitUntil: 'load' })
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    return await work(page)
  } catch (e) {
    signal.throwIfAborted()
    throw e
  } finally {
    signal.removeEventListener('abort', stop)
    await context.close().catch(() => {})
  }
}

export const closeBrowser = async () => void (await (await browser?.catch(() => undefined))?.close())
