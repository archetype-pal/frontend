import { unstable_getResponseFromNextConfig } from 'next/experimental/testing/server';
import { expect, it } from 'vitest';

import nextConfig from './next.config.mjs';

it('sends an old tag page to the tag', async () => {
  const response = await unstable_getResponseFromNextConfig({
    url: 'https://site.example/blog/tag/script',
    nextConfig: nextConfig as Parameters<
      typeof unstable_getResponseFromNextConfig
    >[0]['nextConfig'],
  });
  expect(response.headers.get('location')).toBe('https://site.example/publications/tags/script');
});
