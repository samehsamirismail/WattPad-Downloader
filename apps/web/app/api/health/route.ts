import { pingDatabase } from '@app/core/health'

export const dynamic = 'force-dynamic'

/** For the uptime monitor and for Render's release check. */
export async function GET() {
  const ok = await pingDatabase().then(() => true, () => false)
  return Response.json({ ok }, { status: ok ? 200 : 503 })
}
