import { z } from 'zod'
import { OAuthStart } from '@app/shared/schemas'
import { startSocial } from '@app/core/auth'
import { requireUser } from '@app/core/guard'
import { json, publicRoute, readJson } from '@/lib/route'

export const POST = publicRoute('/auth/oauth/start', async ({ req, client }) => {
  const { provider, link } = await readJson(req, OAuthStart)
  const url = await startSocial(client, provider, link ? await requireUser(client) : null)
  return json(z.object({ url: z.string() }), { url })
})
