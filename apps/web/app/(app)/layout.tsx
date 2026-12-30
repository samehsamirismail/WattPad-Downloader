import type { ReactNode } from 'react'
import { ConversionWatcher } from '@/components/conversion-watcher'
import { Header } from '@/components/shell'
import { pageUser } from '@/lib/page'

export default async function AppLayout({ children }: { children: ReactNode }) {
  return <><Header user={await pageUser()} />{children}<ConversionWatcher /></>
}
