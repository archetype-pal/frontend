import { beforeEach, describe, expect, it, vi } from 'vitest';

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
vi.mock('@/components/content/publication-pages', () => ({ fetchPublicationBySlug }));
vi.mock('@/lib/site-features-server', () => ({ readSiteFeatures }));

import PublicationKindLayout from './layout';

let config: SiteFeaturesConfig;

const renderKind = (kind: string) =>
  PublicationKindLayout({ children: 'list', params: Promise.resolve({ kind }) });

beforeEach(() => {
  config = getDefaultConfig();
  readSiteFeatures.mockResolvedValue(config);
  fetchPublicationBySlug.mockResolvedValue(null);
});

describe('/publications/[kind]', () => {
  it('404s what is neither a kind nor a post', async () => {
    await expect(renderKind('press')).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('opens a post in its first section that is on', async () => {
    fetchPublicationBySlug.mockResolvedValue({ slug: 'x', is_news: true, is_blog_post: true });
    await expect(renderKind('x')).rejects.toThrow('/publications/news/x');
    config.sections.news = false;
    await expect(renderKind('x')).rejects.toThrow('/publications/blogs/x');
    config.sections.blogs = false;
    await expect(renderKind('x')).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it("404s a kind whose section is off, by the section's own key", async () => {
    config.sections.featureArticles = false;
    await expect(renderKind('feature')).rejects.toThrow('NEXT_NOT_FOUND');
    await expect(renderKind('news')).resolves.toBe('list');
  });

  it('renders a kind whose section is on', async () => {
    await expect(renderKind('blogs')).resolves.toBe('list');
  });
});
