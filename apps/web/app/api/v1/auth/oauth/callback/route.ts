import { redirect } from 'next/navigation'
import { SocialProvider } from '@app/shared/schemas'
import { finishSocial } from '@app/core/auth'
import { AppError } from '@app/core/errors'
import { requireUser } from '@app/core/guard'
import { describeError, log } from '@app/core/log'
import { publicRoute } from '@/lib/route'

const PAGES: Record<string, string> = { library: '/library', finish: '/finish', suspended: '/suspended' }

/** Facebook and Apple send people back here. It always answers with a redirect to a page. */
export const GET = publicRoute('/auth/oauth/callback', async ({ req, client, visitor }) => {
  const query = new URL(req.url).searchParams
  const provider = SocialProvider.safeParse(query.get('provider'))
  const before = await requireUser(client).catch(() => null)
  const back = before ? '/account' : '/sign-in'
  const code = query.get('code')
  if (!code || !provider.success) {
    // Canceling is not an error, so the page shows no message for it (DESIGN 9.3).
    const reason = query.get('error_code') === 'identity_already_exists' ? 'taken'
      : query.get('error') === 'access_denied' ? '' : 'provider'
    redirect(reason ? `${back}?problem=${reason}` : back)
  }
  let target: string
  try {
    const next = await finishSocial(client, code, provider.data, before, visitor)
    target = before && next === 'library' ? '/account?added=1' : (PAGES[next] ?? '/library')
  } catch (e) {
    if (!(e instanceof AppError)) log({ event: 'error', action: 'oauth', error: describeError(e) })
    target = e instanceof AppError && e.code === 'LINK_REQUIRED' ? '/sign-in?problem=link' : `${back}?problem=provider`
  }
  redirect(target)
})
