import { workerHealthy } from '@app/core/health'

export const dynamic = 'force-dynamic'

/** Fails if the worker has not reported for 2 minutes or a job has waited for over 5 (NFR11). */
export async function GET() {
  const ok = await workerHealthy().catch(() => false)
  return Response.json({ ok }, { status: ok ? 200 : 503 })
}
