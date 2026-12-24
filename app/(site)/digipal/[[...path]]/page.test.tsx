import { expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => {
  const stop = (kind: string) => (href?: string) => {
    throw new Error(`${kind} ${href ?? ''}`.trim());
  };
  return {
    notFound: stop('404'),
    redirect: stop('for now'),
    permanentRedirect: stop('for good'),
  };
});

import OldAddressPage from './page';

function open(address: string) {
  const url = new URL(address, 'https://site.example');
  return OldAddressPage({
    params: Promise.resolve({ path: url.pathname.split('/').filter(Boolean).slice(1) }),
    searchParams: Promise.resolve(Object.fromEntries(url.searchParams)),
  });
}

it.each([
  ['/digipal/page/81/?graph=739', 'for now /manuscripts/0/images/81'],
  ['/digipal/page/81/copyright', 'for now /manuscripts/0/images/81'],
  ['/digipal/page/?date=1200', 'for good /search/images'],
  ['/digipal/hands', 'for good /search/hands'],
  ['/digipal/hands/22/graphs', 'for good /hands/22'],
  ['/digipal/manuscripts/224/texts/view', 'for good /manuscripts/224'],
  ['/digipal/scribes/35', 'for good /scribes/35'],
  ['/digipal/collection', 'for good /collection'],
  // Searches keep the tab and the keyword.
  ['/digipal/search/facets/?result_type=graphs&allograph=m', 'for now /search/graphs'],
  ['/digipal/search/?result_type=hands&terms=Eadwig+B', 'for now /search/hands?keyword=Eadwig+B'],
  ['/digipal/quicksearch/?basic_search_type=hands&terms=x', 'for now /search/hands?keyword=x'],
  ['/digipal/search/graph/?allograph=m', 'for now /search/graphs'],
  ['/digipal/search/?id=1&result_type=scribes', 'for now /scribes/1'],
  ['/digipal/search/?result_type=unknown', 'for now /search'],
  // Ids that only the old database has, and what was never an address.
  ['/digipal/graphs/12', '404'],
  ['/digipal/collection/shared/1', '404'],
  ['/digipal/page/abc', '404'],
  ['/digipal', '404'],
])('sends %s %s', async (address, outcome) => {
  await expect(open(address)).rejects.toThrow(new Error(outcome));
});
