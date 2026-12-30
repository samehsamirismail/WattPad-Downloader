/**
 * Releases one version to one environment on Render (ARCHITECTURE 17.1).
 * Order: ops image, database migration, web, worker, health check. Any failure stops the release.
 * Used by .github/workflows/release.yml. Usage: node scripts/release.ts <image tag>
 */
const [tag] = process.argv.slice(2)
const need = (name: string) => {
  const v = process.env[name]
  if (!v) { console.error(`Missing environment variable: ${name}`); process.exit(1) }
  return v
}
if (!tag) { console.error('Give the image tag to release.'); process.exit(1) }
const key = need('RENDER_API_KEY'), images = need('IMAGE_PREFIX'), origin = need('APP_ORIGIN')
const services = { ops: need('RENDER_OPS_ID'), web: need('RENDER_WEB_ID'), worker: need('RENDER_WORKER_ID') }

async function render(method: string, path: string, body?: object): Promise<{ id: string; status?: string }> {
  const res = await fetch(`https://api.render.com/v1/services/${path}`, {
    method, signal: AbortSignal.timeout(30_000),
    headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, ...(body && { body: JSON.stringify(body) }),
  })
  if (!res.ok) throw new Error(`Render answered ${res.status} for ${method} ${path}`)
  return (await res.json()) as { id: string; status?: string }
}
async function waitFor(name: string, path: string, good: string): Promise<void> {
  for (let i = 0; i < 90; i++) {
    const { status = 'waiting' } = await render('GET', path)
    if (status === good) return console.log(`${name}: ${status}`)
    if (/failed|canceled|deactivated/.test(status)) throw new Error(`${name}: ${status}`)
    await new Promise((r) => setTimeout(r, 10_000))
  }
  throw new Error(`${name}: not finished after 15 minutes`)
}
async function deploy(name: keyof typeof services): Promise<void> {
  const id = services[name]
  const { id: deployId } = await render('POST', `${id}/deploys`, { imageUrl: `${images}-${name}:${tag}` })
  await waitFor(`deploy ${name}`, `${id}/deploys/${deployId}`, 'live')
}

await deploy('ops')
const job = await render('POST', `${services.ops}/jobs`, { startCommand: 'migrate' })
await waitFor('migrate', `${services.ops}/jobs/${job.id}`, 'succeeded')
await deploy('web')
await deploy('worker')
for (const path of ['/api/health', '/api/health/worker']) {
  let status = 0
  for (let i = 0; i < 12 && status !== 200; i++) {
    if (i) await new Promise((r) => setTimeout(r, 10_000))
    status = await fetch(origin + path, { signal: AbortSignal.timeout(10_000) }).then((r) => r.status, () => 0)
  }
  if (status !== 200) throw new Error(`${path} answered ${status}`)
  console.log(`${path}: ok`)
}
