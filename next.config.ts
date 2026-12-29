import type { NextConfig } from 'next'

const security = [
  // Only this site's own files may load, and no other site may frame it. 'unsafe-inline' is what
  // Next's inline scripts need on static pages; a nonce would make every page render per request.
  {
    key: 'Content-Security-Policy',
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data:",
      "object-src 'none'",
      "base-uri 'none'",
      "form-action 'none'",
      "frame-ancestors 'none'",
    ].join('; '),
  },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
]

const config: NextConfig = {
  poweredByHeader: false,
  // Photos are resized at build time, so /_next/image is unused, and left open anyone could run up its
  // quota. `unoptimized` turns it off in Next; Vercel runs its own copy, which needs the empty allowlist.
  images: { unoptimized: true, localPatterns: [] },
  headers: async () => [
    // Not in dev, where React needs eval and analytics loads from another host.
    ...(process.env.NODE_ENV === 'production' ? [{ source: '/:path*', headers: security }] : []),
    // A photo's folder name comes from its contents, so a given address never changes.
    { source: '/photos/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }] },
  ],
  // ponytail: always English at "/"; add proxy.ts with Accept-Language if Spanish visitors should land on /es.
  redirects: async () => [{ source: '/', destination: '/en', permanent: false }],
}

export default config
