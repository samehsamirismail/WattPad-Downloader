'use client'
import { useState } from 'react'
import { api } from '@app/shared/api-client'
import { AppleLogo, FacebookLogo } from './provider-icons.tsx'
import { Button } from './ui/basic.tsx'
import css from './ui/ui.module.css'

export type Social = 'facebook' | 'apple'
export const SOCIAL_NAME = { facebook: 'Facebook', apple: 'Apple' }

export function SocialButtons({ providers, sms, onPhone, onError }: {
  providers: Social[]; sms: boolean; onPhone: () => void; onError: (e: unknown) => void
}) {
  const [busy, setBusy] = useState<Social | null>(null)
  const start = async (provider: Social) => {
    if (busy) return
    setBusy(provider)
    try {
      window.location.assign((await api<{ url: string }>('POST', '/auth/oauth/start', { provider })).url)
    } catch (e) { onError(e); setBusy(null) }
  }
  return (
    <div className="stack-tight">
      {(['apple', 'facebook'] as const).filter((p) => providers.includes(p)).map((p) => (
        <Button key={p} className={css.provider!} busy={busy === p && `Connecting to ${SOCIAL_NAME[p]}`} onClick={() => void start(p)}>
          {p === 'apple' ? <AppleLogo /> : <FacebookLogo />}Continue with {SOCIAL_NAME[p]}
        </Button>
      ))}
      {sms && <Button className={css.provider!} onClick={onPhone}>Continue with mobile number</Button>}
    </div>
  )
}
