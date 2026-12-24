import { beforeEach, expect, it, vi } from 'vitest';

import { getDefaultConfig } from '@/lib/site-features';

const { fetchPublicationBySlug, readSiteFeatures } = vi.hoisted(() => ({
  fetchPublicationBySlug: vi.fn(),
  readSiteFeatures: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NOT_FOUND');
  },
  permanentRedirect: (href: string) => {
    throw new Error(href);
  },
}));
vi.mock('@/components/content/publication-pages', () => ({ fetchPublicationBySlug }));
vi.mock('@/lib/site-features-server', () => ({ readSiteFeatures }));

import OldPostPage from './page';

const open = (slug: string) => OldPostPage({ params: Promise.resolve({ slug }) });

beforeEach(() => {
  readSiteFeatures.mockResolvedValue(getDefaultConfig());
});

it.each([
  [{ is_featured: true }, '/publications/feature/handwriting'],
  [{ is_blog_post: true }, '/publications/blogs/handwriting'],
])('opens a post with %o where it is now', async (flags, href) => {
  fetchPublicationBySlug.mockResolvedValue({ slug: 'handwriting', ...flags });
  await expect(open('handwriting')).rejects.toThrow(href);
});

it('404s an unknown post, and one whose section is switched off', async () => {
  fetchPublicationBySlug.mockResolvedValue(null);
  await expect(open('unknown')).rejects.toThrow('NOT_FOUND');

  const config = getDefaultConfig();
  config.sections.news = false;
  readSiteFeatures.mockResolvedValue(config);
  fetchPublicationBySlug.mockResolvedValue({ slug: 'cfp', is_news: true });
  await expect(open('cfp')).rejects.toThrow('NOT_FOUND');
});
