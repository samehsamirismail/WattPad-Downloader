import { z } from 'zod'
import { startMfa } from '@app/core/auth'
import { requireAdminRole } from '@app/core/guard'
import { json, publicRoute } from '@/lib/route'

/** The admin role is checked here. The full admin guard would ask for the second factor this sets up. */
export const POST = publicRoute('/auth/mfa/enroll', async ({ client }) => {
  await requireAdminRole(client)
  return json(z.object({ factorId: z.string(), qr: z.string().nullable(), secret: z.string().nullable() }), await startMfa(client))
})
