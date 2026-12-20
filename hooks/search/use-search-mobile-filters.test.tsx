import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';

import type { QueryState } from '@/lib/search-query';
import { useSearchMobileFilters } from './use-search-mobile-filters';

const QUERY_STATE: QueryState = {
  limit: 20,
  offset: 0,
  ordering: null,
  selected_facets: [],
  dateParams: { min_date: '1100', max_date: '1200' },
  extraParams: {},
};

describe('useSearchMobileFilters', () => {
  it("names the item date tag after the site's item date", () => {
    const ref: { current: ReturnType<typeof useSearchMobileFilters> | null } = { current: null };
    function Harness() {
      ref.current = useSearchMobileFilters({
        queryState: QUERY_STATE,
        draftKeyword: '',
        resultType: 'images',
        baseFacetURL: 'https://example.test/api/v1/search/item-images/facets/',
        itemDateName: 'Document Date',
      });
      return null;
    }
    const container = document.createElement('div');
    const root = createRoot(container);
    act(() => root.render(<Harness />));

    expect(ref.current?.mobileActiveTags.map((tag) => tag.label)).toEqual([
      'Document Date: 1100 - 1200',
    ]);
    act(() => root.unmount());
  });
});
