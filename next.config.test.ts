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

describe("Archetype 2's blog pages", () => {
  it.each([
    ['/blog', '/publications/blogs'],
    ['/blog/tag/script', '/publications/tags/script'],
    ['/blog/category/news', '/publications/news'],
    ['/blog/category/feature-of-the-month', '/publications/feature'],
    ['/blog/category/events', '/publications/blogs'],
  ])('sends %s to %s', async (from, to) => {
    expect(await redirectOf(from)).toBe(to);
  });

  it('leaves a post to its own page', async () => {
    expect(await redirectOf('/blog/handwriting')).toBeNull();
  });
});
