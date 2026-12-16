import { beforeEach, describe, expect, it, vi } from 'vitest';

import { getDefaultConfig } from '@/lib/site-features';

const { getPublications, readSiteFeatures } = vi.hoisted(() => ({
  getPublications: vi.fn(),
  readSiteFeatures: vi.fn(),
}));

vi.mock('next/navigation', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/navigation')>()),
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND');
  },
}));
vi.mock('@/utils/api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/api')>()),
  getPublications,
}));
vi.mock('@/lib/site-features-server', () => ({ readSiteFeatures }));

import PublicationTagLayout from './layout';

const renderTag = (tag: string) =>
  PublicationTagLayout({ children: 'list', params: Promise.resolve({ tag }) });

const tagged = (slug: string, flags = {}) => ({
  count: 1,
  results: [{ slug: 'post', tags: [{ name: slug, slug }], ...flags }],
});

beforeEach(() => {
  getPublications.mockReset();
  readSiteFeatures.mockResolvedValue(getDefaultConfig());
});

describe('/publications/tags/[tag]', () => {
  it('404s a tag no publication carries', async () => {
    getPublications.mockResolvedValue({ count: 0, results: [] });
    await expect(renderTag('unknown')).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('looks the tag up by the slug in the URL', async () => {
    const slug = 'écriture';
    getPublications.mockResolvedValue(tagged(slug, { is_blog_post: true }));
    await expect(renderTag(encodeURIComponent(slug))).resolves.toBe('list');
    expect(getPublications).toHaveBeenCalledWith({ keyword: slug, limit: 100 });
  });

  it('404s a tag whose publications have no public page', async () => {
    getPublications.mockResolvedValue(tagged('kindless'));
    await expect(renderTag('kindless')).rejects.toThrow('NEXT_NOT_FOUND');

    const config = getDefaultConfig();
    config.sections.news = false;
    readSiteFeatures.mockResolvedValue(config);
    getPublications.mockResolvedValue(tagged('news-only', { is_news: true }));
    await expect(renderTag('news-only')).rejects.toThrow('NEXT_NOT_FOUND');
  });
});
