import * as React from 'react';
import { describe, expect, it } from 'vitest';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import type { QueryState } from '@/lib/search-query';
import { useSearchQuery } from './use-search-query';

const INITIAL: QueryState = {
  limit: 20,
  offset: 0,
  ordering: null,
  selected_facets: [],
  dateParams: {},
  extraParams: {},
};

const noop = () => {};

type Hook = ReturnType<typeof useSearchQuery>;

function mountHook(
  initialQueryState: QueryState = INITIAL,
  resultType: 'manuscripts' | 'graphs' = 'manuscripts',
  itemDateName?: string
) {
  const ref: { current: Hook | null } = { current: null };

  function Harness() {
    ref.current = useSearchQuery({
      initialQueryState,
      resultType,
      baseFacetURL: 'https://example.test/api/v1/search/manuscripts/facets/',
      submittedKeyword: '',
      setDraftKeyword: noop,
      setSubmittedKeyword: noop,
      handleClearKeyword: noop,
      itemDateName,
    });
    return null;
  }

  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => root.render(<Harness />));

  return {
    get hook() {
      if (!ref.current) throw new Error('hook not mounted');
      return ref.current;
    },
    unmount: () => {
      act(() => root.unmount());
      container.remove();
    },
  };
}

describe('useSearchQuery — sort key convention', () => {
  it('toggles direction on a repeated column click even after the dropdown set the sort', () => {
    const h = mountHook();
    try {
      // The Sort-by dropdown writes the CANONICAL attribute…
      act(() => h.hook.handleSortChange({ attribute: 'shelfmark', descending: false }));
      expect(h.hook.queryState.ordering).toBe('shelfmark');

      // …and the column header hands back the `_exact` filter form for the same
      // field. Comparing the two conventions used to look like a different
      // column, resetting to ascending instead of flipping.
      act(() => h.hook.handleSort({ sortKey: 'shelfmark_exact' }));
      expect(h.hook.queryState.ordering).toBe('-shelfmark');

      // And it keeps alternating.
      act(() => h.hook.handleSort({ sortKey: 'shelfmark_exact' }));
      expect(h.hook.queryState.ordering).toBe('shelfmark');
    } finally {
      h.unmount();
    }
  });

  it('toggles across repeated header clicks on the same column', () => {
    const h = mountHook();
    try {
      act(() => h.hook.handleSort({ sortKey: 'number_of_images_exact' }));
      expect(h.hook.queryState.ordering).toBe('number_of_images');

      act(() => h.hook.handleSort({ sortKey: 'number_of_images_exact' }));
      expect(h.hook.queryState.ordering).toBe('-number_of_images');

      // A different column restarts at ascending.
      act(() => h.hook.handleSort({ sortKey: 'catalogue_numbers_exact' }));
      expect(h.hook.queryState.ordering).toBe('catalogue_numbers');
    } finally {
      h.unmount();
    }
  });

  it('stores the canonical attribute, not the `_exact` filter form', () => {
    const h = mountHook();
    try {
      act(() => h.hook.handleSort({ sortKey: 'number_of_annotations_exact' }));
      expect(h.hook.queryState.ordering).toBe('number_of_annotations');
    } finally {
      h.unmount();
    }
  });

  it('sorting resets the offset so the new order starts at page 1', () => {
    const h = mountHook();
    try {
      act(() => h.hook.handlePage(8));
      expect(h.hook.queryState.offset).toBe(140);

      act(() => h.hook.handleSort({ sortKey: 'shelfmark_exact' }));
      expect(h.hook.queryState.offset).toBe(0);
    } finally {
      h.unmount();
    }
  });

  it('a header click keeps every other part of the query', () => {
    const initial: QueryState = {
      ...INITIAL,
      selected_facets: ['type_exact:Charter'],
      dateParams: { min_date: '1100' },
      extraParams: { qb: '{"combinator":"and","rules":[]}', matching_strategy: 'all' },
    };
    const h = mountHook(initial);
    try {
      act(() => h.hook.handleSort({ sortKey: 'shelfmark_exact' }));
      expect(h.hook.queryState).toEqual({ ...initial, ordering: 'shelfmark' });
    } finally {
      h.unmount();
    }
  });

  it('clears the ordering when the dropdown selects Relevance', () => {
    const h = mountHook();
    try {
      act(() => h.hook.handleSortChange({ attribute: 'date_min', descending: true }));
      expect(h.hook.queryState.ordering).toBe('-date_min');

      act(() => h.hook.handleSortChange({ attribute: null, descending: false }));
      expect(h.hook.queryState.ordering).toBeNull();
    } finally {
      h.unmount();
    }
  });
});

describe('useSearchQuery item date tag', () => {
  it("names the item date tag after the site's item date", () => {
    const view = mountHook(
      { ...INITIAL, dateParams: { min_date: '1100', max_date: '1200' } },
      'graphs',
      'Document Date'
    );

    expect(view.hook.activeTags.map((tag) => tag.label)).toEqual(['Document Date: 1100 - 1200']);
    view.unmount();
  });
});

describe('useSearchQuery date tags on Graphs', () => {
  it('removes the Hand Date tag and keeps the plain date window', () => {
    const view = mountHook(
      {
        ...INITIAL,
        dateParams: {
          min_date: '1100',
          max_date: '1200',
          hand_date__min_date: '900',
          hand_date__max_date: '1000',
        },
      },
      'graphs'
    );
    const handDateTag = view.hook.activeTags.find((tag) => tag.label.startsWith('Hand Date'));
    expect(handDateTag).toBeDefined();

    act(() => view.hook.handleRemoveTag(handDateTag!));

    expect(view.hook.queryState.dateParams).toEqual({ min_date: '1100', max_date: '1200' });
    expect(view.hook.activeTags.map((tag) => tag.label)).toEqual(['Date: 1100 - 1200']);
    view.unmount();
  });
});
