import type { MetadataRoute } from 'next';
import { env } from '@/lib/env';

// Rendered per request: the site URL is only known once the server runs.
export const dynamic = 'force-dynamic';

const BASE_URL = env.siteUrl;

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/backoffice/', '/api/', '/login'],
      },
    ],
    sitemap: `${BASE_URL}/sitemap.xml`,
  };
}
