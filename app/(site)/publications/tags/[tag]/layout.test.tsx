import { beforeEach, describe, expect, it, vi } from 'vitest';

const { getPublications } = vi.hoisted(() => ({ getPublications: vi.fn() }));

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

import PublicationTagLayout from './layout';

const renderTag = (tag: string) =>
  PublicationTagLayout({ children: 'list', params: Promise.resolve({ tag }) });

beforeEach(() => getPublications.mockReset());

describe('/publications/tags/[tag]', () => {
  it('404s a tag no publication carries', async () => {
    getPublications.mockResolvedValue({ count: 0, results: [] });
    await expect(renderTag('unknown')).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('looks the tag up by the slug in the URL', async () => {
    const slug = 'écriture';
    getPublications.mockResolvedValue({ count: 1, results: [{ tags: [{ name: slug, slug }] }] });
    await expect(renderTag(encodeURIComponent(slug))).resolves.toBe('list');
    expect(getPublications).toHaveBeenCalledWith({ keyword: slug, limit: 1 });
  });
});
