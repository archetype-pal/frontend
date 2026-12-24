import withBundleAnalyzer from '@next/bundle-analyzer';
import createNextIntlPlugin from 'next-intl/plugin';

const analyze = withBundleAnalyzer({ enabled: process.env.ANALYZE === 'true' });
const withNextIntl = createNextIntlPlugin('./lib/i18n.ts');

const nextConfig = {
  reactStrictMode: true,
  experimental: {
    optimizePackageImports: ['lucide-react'],
  },
  logging: {
    fetches: {
      fullUrl: true,
      hmrRefreshes: true,
    },
  },
  async redirects() {
    return [
      // Archetype 2's blog pages, which publications cite. Its posts are in
      // app/(site)/blog, and its records and searches in app/(site)/digipal.
      { source: '/blog', destination: '/publications/blogs', permanent: true },
      { source: '/blog/tag/:slug', destination: '/publications/tags/:slug', permanent: true },
      { source: '/blog/category/news', destination: '/publications/news', permanent: true },
      {
        source: '/blog/category/feature-of-the-month',
        destination: '/publications/feature',
        permanent: true,
      },
      { source: '/blog/category/:rest*', destination: '/publications/blogs', permanent: true },
    ];
  },
  // External hosts used across the app (IIIF thumbnails keep `unoptimized` per-image).
  images: {
    remotePatterns: [
      // Sipi – IIIF server (dev host port; see api/compose.yaml image_server)
      {
        protocol: 'http',
        hostname: 'localhost',
        port: '8182',
        pathname: '/**',
      },
      // Django media
      {
        protocol: 'http',
        hostname: 'localhost',
        port: '8000',
        pathname: '/media/**',
      },
      // Production hosts
      {
        protocol: 'https',
        hostname: 'archetype.gla.ac.uk',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'beta.archetype-pal.ink',
        pathname: '/**',
      },
    ],
  },

  // CSP is set dynamically per request in proxy.ts (nonce-based).
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ];
  },
  turbopack: {},
  output: 'standalone',
};

export default analyze(withNextIntl(nextConfig));
