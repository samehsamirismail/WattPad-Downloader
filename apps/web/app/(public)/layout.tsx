import type { ReactNode } from 'react'
import { Footer, Header } from '@/components/shell'
import { maybeUser } from '@/lib/page'

export default async function PublicLayout({ children }: { children: ReactNode }) {
  return <><Header user={await maybeUser()} />{children}<Footer /></>
}
