import type { MetadataRoute } from 'next'
import { PRODUCT_NAME } from '@app/shared/limits'
import { tokens } from '@app/shared/tokens'

/** Lets people add the site to their home screen, where it opens in its own window. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/', name: PRODUCT_NAME, short_name: PRODUCT_NAME, start_url: '/library', display: 'standalone',
    description: 'Write stories, publish them, and download them as EPUB or PDF books.',
    background_color: tokens.color.paper, theme_color: tokens.color.cloth,
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
