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
      // Archetype 2's addresses, which publications cite. The import kept the ids of images,
      // manuscripts, hands and scribes. Posts are in app/(site)/blog, searches in app/digipal.
      { source: '/digipal/page', destination: '/search/images', permanent: true },
      // The image's layout corrects the 0. Not permanent: these links can also name one
      // annotation, by an id that v3 does not have yet.
      {
        source: '/digipal/page/:id(\\d+)/:rest*',
        destination: '/manuscripts/0/images/:id',
        permanent: false,
      },
      {
        source: '/digipal/:type(manuscripts|hands|scribes)',
        destination: '/search/:type',
        permanent: true,
      },
      {
        source: '/digipal/:type(manuscripts|hands|scribes)/:id(\\d+)/:rest*',
        destination: '/:type/:id',
        permanent: true,
      },
      { source: '/digipal/collection', destination: '/collection', permanent: true },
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
