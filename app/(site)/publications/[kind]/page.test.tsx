import { beforeEach, expect, it, vi } from 'vitest';

import { getDefaultConfig, type SiteFeaturesConfig } from '@/lib/site-features';

const { fetchPublicationBySlug, readSiteFeatures } = vi.hoisted(() => ({
  fetchPublicationBySlug: vi.fn(),
  readSiteFeatures: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
  redirect: (href: string) => {
    throw new Error(href);
  },
}));
vi.mock('@/components/content/publication-pages', () => ({
  fetchPublicationBySlug,
  PublicationListPage: () => null,
}));
vi.mock('@/lib/site-features-server', () => ({ readSiteFeatures }));

import PublicationsByKindPage from './page';

let config: SiteFeaturesConfig;
const open = (kind: string) => PublicationsByKindPage({ params: Promise.resolve({ kind }) });

beforeEach(() => {
  config = getDefaultConfig();
  readSiteFeatures.mockResolvedValue(config);
});

it('opens a post in its first section that is on', async () => {
  fetchPublicationBySlug.mockResolvedValue({ slug: 'x', is_news: true, is_blog_post: true });
  await expect(open('x')).rejects.toThrow('/publications/news/x');
  config.sections.news = false;
  await expect(open('x')).rejects.toThrow('/publications/blogs/x');
  config.sections.blogs = false;
  await expect(open('x')).rejects.toThrow('NEXT_NOT_FOUND');
});

it('404s what is neither a kind nor a post', async () => {
  fetchPublicationBySlug.mockResolvedValue(null);
  await expect(open('press')).rejects.toThrow('NEXT_NOT_FOUND');
});
