import { openPublishedCover } from '@app/core/published'
import { idFrom, publicRoute } from '@/lib/route'

export const GET = publicRoute('/published/:id/cover', async (ctx) =>
  new Response(await openPublishedCover(idFrom(ctx)), { headers: { 'Content-Type': 'image/jpeg' } }), 'publicCover')
