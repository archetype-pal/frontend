import { afterEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_QUERY } from '@/lib/search-query';
import { jsonResponse } from '@/test/responses';
import type { FacetData } from '@/types/facets';
import {
  fetchDateBounds,
  fetchFacetsAndResults,
  getSearchResultsQueryOptions,
  withFixedDateBounds,
} from '@/utils/fetch-facets';

describe('getSearchResultsQueryOptions', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('keeps the query key public while fetching through an internal server URL', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ total: 0, results: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      )
    );

    const query = getSearchResultsQueryOptions('manuscripts', DEFAULT_QUERY, 'Kelso', {
      fetchBaseUrl: 'http://host.docker.internal:8000',
      keyBaseUrl: 'http://localhost:8000',
    });

    expect(query.apiUrl).toBe(
      'http://host.docker.internal:8000/api/v1/search/item-parts/facets/?limit=20&offset=0&q=Kelso'
    );
    expect(query.queryKey).toEqual([
      'search',
      'manuscripts',
      'facets',
      'http://localhost:8000/api/v1/search/item-parts/facets/?limit=20&offset=0&q=Kelso',
    ]);

    await query.queryFn({});

    expect(fetch).toHaveBeenCalledWith(
      'http://host.docker.internal:8000/api/v1/search/item-parts/facets/?limit=20&offset=0&q=Kelso',
      expect.objectContaining({ cache: 'no-store' })
    );
  });
});

describe('fetchDateBounds', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reads the index date extent from an unfiltered request', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse({
          facetStats: { date_min: { min: 1093, max: 1308 }, date_max: { min: 1094, max: 1309 } },
        })
      )
    );

    await expect(fetchDateBounds('manuscripts')).resolves.toEqual([1093, 1309]);
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining(
        '/api/v1/search/item-parts/facets/?limit=1&facets=date_min%2Cdate_max&attributes_to_retrieve=id'
      ),
      expect.objectContaining({ cache: 'no-store' })
    );
  });

  it('starts at the first real year when some records have none', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        jsonResponse({
          facetStats: { date_min: { min: 0, max: 1308 }, date_max: { min: 0, max: 1309 } },
          facetDistribution: { date_min: { '0': 3, '1095': 7, '1093': 1 } },
        })
      )
    );

    await expect(fetchDateBounds('manuscripts')).resolves.toEqual([1093, 1309]);
    const found = await fetchFacetsAndResults('manuscripts');
    expect(found?.facets.text_date).toMatchObject({ range: [1093, 1309] });
  });

  it('reads the hand date extent on Graphs', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse({
          facetStats: {
            date_min: { min: 1093, max: 1308 },
            date_max: { min: 1094, max: 1309 },
            hand_date_min: { min: 780, max: 1180 },
            hand_date_max: { min: 800, max: 1200 },
          },
        })
      )
    );

    await expect(fetchDateBounds('graphs')).resolves.toEqual([780, 1200]);
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining(
        '/api/v1/search/graphs/facets/?limit=1&facets=hand_date_min%2Chand_date_max&attributes_to_retrieve=id'
      ),
      expect.objectContaining({ cache: 'no-store' })
    );
  });

  it('has no hand date bounds when the graphs index lacks the hand date', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse({
          facetStats: { date_min: { min: 1093, max: 1308 }, date_max: { min: 1094, max: 1309 } },
        })
      )
    );

    await expect(fetchDateBounds('graphs')).resolves.toBeNull();
  });

  it('has no bounds for an index without dates', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ facetStats: {} })));

    await expect(fetchDateBounds('scribes')).resolves.toBeNull();
  });
});

describe('withFixedDateBounds', () => {
  const narrowed: FacetData = {
    text_date: { kind: 'range', range: [1150, 1200], defaultValue: [1150, 1200] },
  };

  it('replaces the narrowed range with the index bounds', () => {
    expect(withFixedDateBounds(narrowed, [1093, 1309], ['text_date']).text_date).toEqual({
      kind: 'range',
      range: [1093, 1309],
      defaultValue: [1093, 1309],
      full: true,
    });
  });

  it('keeps the date facet when a date window leaves no results', () => {
    expect(withFixedDateBounds({}, [1093, 1309], ['text_date']).text_date).toBeDefined();
  });

  it('adds no facet for a date the tab does not show', () => {
    expect(withFixedDateBounds({}, [1093, 1309], [])).toEqual({});
  });

  it('fixes the range of the filter that holds the hand date', () => {
    expect(withFixedDateBounds({}, [780, 1200], ['hand_date'], 'hand_date')).toEqual({
      hand_date: { kind: 'range', range: [780, 1200], defaultValue: [780, 1200], full: true },
    });
    expect(withFixedDateBounds({}, [780, 1200], ['allograph'], 'hand_date')).toEqual({});
  });

  it('leaves the facets as they are until the bounds are known', () => {
    expect(withFixedDateBounds(narrowed, null, ['text_date'])).toBe(narrowed);
  });
});
