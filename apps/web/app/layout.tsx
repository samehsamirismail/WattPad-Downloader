import './fonts.css'
import './tokens.css'
import './global.css'
import type { Metadata, Viewport } from 'next'
import { headers } from 'next/headers'
import type { ReactNode } from 'react'
import { PRODUCT_NAME } from '@app/shared/limits'
import { Providers } from '@/components/providers'

export const metadata: Metadata = {
  title: { default: `${PRODUCT_NAME}: turn your chapters into a book file`, template: `%s | ${PRODUCT_NAME}` },
  description: 'Add your chapters once and get a clean EPUB or PDF, with a cover and table of contents.',
}
export const viewport: Viewport = { themeColor: '#0B4F5C' }

export default async function RootLayout({ children }: { children: ReactNode }) {
  await headers() // every page is rendered on request, because its nonce changes each time
  return (
    <html lang="en">
      <body>
        <a className="skip" href="#main">Skip to main content</a>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
