import { notFound, permanentRedirect, redirect } from 'next/navigation';

import { SEARCH_RESULT_TYPES } from '@/lib/search-types';

const RECORDS = ['manuscripts', 'hands', 'scribes'];
const isId = (value: string | undefined): value is string => /^\d+$/.test(value ?? '');

function searchTarget(view: string | undefined, param: (name: string) => string): string {
  const wanted =
    param('result_type') || param('basic_search_type') || (view === 'graph' ? 'graphs' : '');
  // The address of a record before it had a page of its own.
  if (RECORDS.includes(wanted) && isId(param('id'))) return `/${wanted}/${param('id')}`;

  const type = SEARCH_RESULT_TYPES.find((name) => name === wanted);
  const keyword = param('terms').trim();
  const query = keyword ? `?${new URLSearchParams({ keyword })}` : '';
  return `/search${type ? `/${type}` : ''}${query}`;
}

/**
 * Archetype 2's addresses, which publications cite. The import kept the ids of images,
 * manuscripts, hands and scribes. The old filters are dropped: their names mean something
 * else here, or nothing.
 */
export default async function OldAddressPage({
  params,
  searchParams,
}: {
  params: Promise<{ path?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ path = [] }, query] = await Promise.all([params, searchParams]);
  const [section, id] = path;
  const param = (name: string) => [query[name]].flat()[0] ?? '';

  if (section === 'page') {
    // The image's layout corrects the 0. Not permanent: these links can also name one
    // annotation, by an id that v3 does not have yet.
    if (isId(id)) redirect(`/manuscripts/0/images/${id}`);
    if (!id) permanentRedirect('/search/images');
  }
  if (RECORDS.includes(section)) {
    if (isId(id)) permanentRedirect(`/${section}/${id}`);
    if (!id) permanentRedirect(`/search/${section}`);
  }
  if (section === 'search' || section === 'quicksearch') redirect(searchTarget(id, param));
  // A shared collection names annotations by the same missing ids.
  if (section === 'collection' && !id) permanentRedirect('/collection');
  notFound();
}
