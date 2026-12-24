import { unstable_getResponseFromNextConfig } from 'next/experimental/testing/server';
import { describe, expect, it } from 'vitest';

import nextConfig from './next.config.mjs';

async function redirectOf(path: string): Promise<string | null> {
  const response = await unstable_getResponseFromNextConfig({
    url: `https://site.example${path}`,
    nextConfig: nextConfig as Parameters<
      typeof unstable_getResponseFromNextConfig
    >[0]['nextConfig'],
  });
  return response.headers.get('location')?.replace('https://site.example', '') ?? null;
}

describe("Archetype 2's addresses", () => {
  it.each([
    ['/digipal/page', '/search/images'],
    ['/digipal/page/81', '/manuscripts/0/images/81'],
    ['/digipal/page/81/copyright', '/manuscripts/0/images/81'],
    ['/digipal/hands', '/search/hands'],
    ['/digipal/hands/22', '/hands/22'],
    ['/digipal/manuscripts/224/pages', '/manuscripts/224'],
    ['/digipal/scribes/35', '/scribes/35'],
    ['/digipal/collection', '/collection'],
    ['/blog', '/publications/blogs'],
    ['/blog/tag/script', '/publications/tags/script'],
    ['/blog/category/news', '/publications/news'],
    ['/blog/category/feature-of-the-month', '/publications/feature'],
    ['/blog/category/events', '/publications/blogs'],
  ])('sends %s to %s', async (from, to) => {
    expect(await redirectOf(from)).toBe(to);
  });

  // The first two need ids only the old database has; the last two have their own route.
  it.each([
    '/digipal/graphs/12',
    '/digipal/collection/shared/1',
    '/digipal/page/abc',
    '/digipal/search/facets',
    '/blog/handwriting',
  ])('leaves %s alone', async (path) => {
    expect(await redirectOf(path)).toBeNull();
  });
});
