import type { MetadataRoute } from 'next';
import { apiFetch } from '@/lib/api-fetch';
import { env } from '@/lib/env';
import { getPublishedPages } from '@/lib/pages-server';
import { pageHref } from '@/lib/pages';
import { readSiteFeatures } from '@/lib/site-features-server';
import { getEnabledSearchCategories } from '@/lib/site-features';
import { getPublicationRoutes } from '@/lib/publications';

// Rendered per request: the site URL is only known once the server runs.
export const dynamic = 'force-dynamic';

const BASE_URL = env.siteUrl;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteFeatures = await readSiteFeatures();
  const searchRoutes: MetadataRoute.Sitemap =
    siteFeatures.sections.search !== false
      ? getEnabledSearchCategories(siteFeatures).map((type) => ({
          url: `${BASE_URL}/search/${type}`,
          changeFrequency: 'weekly',
          priority: type === 'manuscripts' ? 0.9 : 0.7,
        }))
      : [];

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: BASE_URL, lastModified: new Date(), changeFrequency: 'weekly', priority: 1 },
    ...searchRoutes,
    { url: `${BASE_URL}/publications/news`, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${BASE_URL}/publications/blogs`, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${BASE_URL}/publications/feature`, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${BASE_URL}/collection`, changeFrequency: 'monthly', priority: 0.5 },
    // The 3 former built-in about pages (historical-context, accessibility,
    // about-models-of-authority) are now DB-backed Pages and come from the
    // `getPublishedPages()` loop below, alongside any admin-created ones.
  ];

  const dynamicRoutes: MetadataRoute.Sitemap = [];

  try {
    const pubRes = await apiFetch('/api/v1/media/publications/?limit=500');
    if (pubRes.ok) {
      const pubData = await pubRes.json();
      const pubs = pubData.results ?? pubData ?? [];
      for (const pub of pubs) {
        if (!pub.slug) continue;
        for (const route of getPublicationRoutes(pub, pub.slug)) {
          dynamicRoutes.push({
            url: `${BASE_URL}${route.href}`,
            lastModified: pub.updated_at ? new Date(pub.updated_at) : undefined,
            changeFrequency: 'monthly',
            priority: 0.6,
          });
        }
      }
    }
  } catch {
    // Non-critical: sitemap still works with static routes only
  }

  const pages = await getPublishedPages();
  for (const page of pages) {
    dynamicRoutes.push({
      url: `${BASE_URL}${pageHref(page.slug)}`,
      lastModified: page.updated_at ? new Date(page.updated_at) : undefined,
      changeFrequency: 'yearly',
      priority: 0.4,
    });
  }

  return [...staticRoutes, ...dynamicRoutes];
}
