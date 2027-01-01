import './fonts.css'
import './tokens.css'
import './global.css'
import type { Metadata, Viewport } from 'next'
import { headers } from 'next/headers'
import type { ReactNode } from 'react'
import { PRODUCT_NAME } from '@app/shared/limits'
import { tokens } from '@app/shared/tokens'
import { Providers } from '@/components/providers'

export const metadata: Metadata = {
  title: { default: `${PRODUCT_NAME}: write, publish and download stories`, template: `%s | ${PRODUCT_NAME}` },
  description: 'Write stories, publish them for anyone to read, and download them as EPUB or PDF books.',
}
export const viewport: Viewport = { themeColor: tokens.color.paper, interactiveWidget: 'resizes-content', viewportFit: 'cover' }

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
