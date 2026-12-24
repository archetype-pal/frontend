import { NextRequest } from 'next/server';
import { expect, it } from 'vitest';

import { env } from '@/lib/env';
import { GET } from './route';

it.each([
  ['?result_type=graphs&allograph=m&page=1', '/search/graphs'],
  ['?result_type=hands&terms=Eadwig+Basan', '/search/hands?keyword=Eadwig+Basan'],
  ['?result_type=unknown', '/search'],
  ['', '/search'],
])('keeps the tab and the keyword of %s', (query, target) => {
  const response = GET(new NextRequest(`${env.siteUrl}/digipal/search/facets/${query}`));
  expect(response.status).toBe(308);
  expect(response.headers.get('location')).toBe(`${env.siteUrl}${target}`);
});
