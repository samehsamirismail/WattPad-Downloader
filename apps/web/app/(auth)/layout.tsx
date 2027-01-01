import type { ReactNode } from 'react'
import { Footer, Header, shellCss as css } from '@/components/shell'
import { maybeUser } from '@/lib/page'

export default async function AuthLayout({ children }: { children: ReactNode }) {
  return <><Header user={await maybeUser()} /><div className={css.auth}>{children}</div><Footer /></>
}
