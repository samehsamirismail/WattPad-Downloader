import type { NextConfig } from 'next'

const headers = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
]

const config: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  transpilePackages: ['@app/core', '@app/shared'],
  serverExternalPackages: ['sharp', 'pg', 'sanitize-html'],
  typedRoutes: false,
  // Proxy adds the content security policy, because its nonce changes with every page.
  headers: async () => [
    { source: '/:path*', headers },
    { source: '/api/:path*', headers: [
      { key: 'Content-Security-Policy', value: "default-src 'none'; frame-ancestors 'none'" },
      { key: 'Cache-Control', value: 'private, no-store' },
    ] },
    // Short and never shared, so a story that is taken down disappears soon.
    { source: '/api/v1/published/:id/cover', headers: [{ key: 'Cache-Control', value: 'private, max-age=600' }] },
  ],
}
export default config
