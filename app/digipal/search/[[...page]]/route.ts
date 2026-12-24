import { NextResponse, type NextRequest } from 'next/server';

import { env } from '@/lib/env';
import { SEARCH_RESULT_TYPES } from '@/lib/search-types';

/** Archetype 2's searches: keeps the tab and the keyword. Its filters have other names here. */
export function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const type = SEARCH_RESULT_TYPES.find((name) => name === params.get('result_type'));
  const url = new URL(type ? `/search/${type}` : '/search', env.siteUrl);
  const terms = params.get('terms')?.trim();
  if (terms) url.searchParams.set('keyword', terms);
  return NextResponse.redirect(url, 308);
}
