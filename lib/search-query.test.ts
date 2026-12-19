import { describe, expect, it } from 'vitest';
import {
  buildActiveQueryTags,
  buildAdvancedExtraParams,
  buildDateFilterTag,
  buildQueryString,
  clearDateFilters,
  dateTagField,
  formatFacetTitle,
  normalizeQueryState,
  parseQueryRootFromUrl,
  resetQueryForTypeChange,
  resolveFacetClick,
  stateFromSearchParams,
} from './search-query';
import type { QueryGroup, QueryState } from './search-query';

describe('query-builder qb round-trip', () => {
  it('decodes the encoded tree across every base64url padding length', () => {
    // Vary the JSON length by one char per iteration so the base64url length
    // cycles through all `% 4` residues — including the 2/3 cases whose padding
    // a buggy `-len % 4` computed as negative, throwing and dropping the tree.
    for (let i = 0; i < 8; i++) {
      const root: QueryGroup = {
        id: 'g',
        t: 'group',
        op: 'AND',
        items: [{ id: 'c', t: 'cond', field: 'repository_name', op: 'gte', value: 'x'.repeat(i) }],
      };
      const { qb } = buildAdvancedExtraParams({
        enabled: true,
        matchingStrategy: 'all',
        searchField: '',
        queryRoot: root,
      });
      const decoded = parseQueryRootFromUrl(new URLSearchParams({ qb: qb as string }));
      expect(decoded).toEqual(root);
    }
  });
});

describe('buildActiveQueryTags', () => {
  it('builds keyword, date, and facet tags in expected order', () => {
    const tags = buildActiveQueryTags({
      submittedKeyword: '  DCD   Misc  ',
      dateParams: { min_date: '1100', max_date: '1200' },
      selectedFacets: ['repository_name_exact:Durham'],
      searchType: 'manuscripts',
      extraParams: {},
    });

    expect(tags.map((t) => t.label)).toEqual([
      'Keyword: DCD Misc',
      'Date: 1100 - 1200',
      'Repository: Durham',
    ]);
  });
});

describe('search-query utilities', () => {
  it('normalizes selected facets, ordering, and date params', () => {
    const normalized = normalizeQueryState({
      limit: 20,
      offset: 0,
      ordering: ' repository_name_exact ',
      selected_facets: [
        ' type_exact:Charter ',
        '',
        'type_exact:Charter',
        'repository_name_exact:Durham',
      ],
      dateParams: { min_date: ' 1100 ', max_date: ' ', at_most_or_least: '', date_diff: ' 20 ' },
    });

    expect(normalized.selected_facets).toEqual([
      'repository_name_exact:Durham',
      'type_exact:Charter',
    ]);
    expect(normalized.ordering).toBe('repository_name_exact');
    expect(normalized.dateParams).toEqual({ min_date: '1100', date_diff: '20' });
  });

  it('builds a stable query string from normalized state', () => {
    const query = buildQueryString({
      limit: 20,
      offset: 0,
      ordering: ' repository_name_exact ',
      selected_facets: ['type_exact:Charter', 'repository_name_exact:Durham', 'type_exact:Charter'],
      dateParams: { min_date: '1100', max_date: '1200' },
    });
    expect(query).toBe(
      'selected_facets=repository_name_exact%3ADurham&selected_facets=type_exact%3ACharter&limit=20&offset=0&ordering=repository_name_exact&min_date=1100&max_date=1200'
    );
  });

  it('parses search params with defaults', () => {
    const params = new URLSearchParams('selected_facets=type_exact%3ACharter&limit=50');
    const state = stateFromSearchParams(params);
    expect(state).toEqual({
      selected_facets: ['type_exact:Charter'],
      limit: 50,
      offset: 0,
      ordering: null,
      dateParams: {},
      extraParams: {},
    });
  });

  it('builds date tag with precision', () => {
    const tag = buildDateFilterTag({
      min_date: '1100',
      max_date: '1200',
      at_most_or_least: 'at most',
      date_diff: '15',
    });
    expect(tag?.label).toBe('Date: 1100 - 1200, at most 15');
  });

  it('names the hands date tag and filter after the hand', () => {
    const tags = buildActiveQueryTags({
      submittedKeyword: '',
      dateParams: { min_date: '1100', max_date: '1200' },
      selectedFacets: [],
      searchType: 'hands',
    });

    expect(tags.map((t) => [t.facetKey, t.label])).toEqual([
      ['__date__', 'Hand Date: 1100 - 1200'],
    ]);
    expect(formatFacetTitle('text_date', 'hands')).toBe('Hand Date');
    expect(formatFacetTitle('text_date', 'manuscripts')).toBe('Text Date');
  });

  it('names the scribes date tag and filter after the period', () => {
    const tags = buildActiveQueryTags({
      submittedKeyword: '',
      dateParams: { min_date: '1000', max_date: '1100' },
      selectedFacets: [],
      searchType: 'scribes',
    });

    expect(tags.map((t) => [t.facetKey, t.label])).toEqual([['__date__', 'Period: 1000 - 1100']]);
    expect(formatFacetTitle('text_date', 'scribes')).toBe('Period');
  });
});

describe('resetQueryForTypeChange', () => {
  it('wipes all per-type filter/sort/page state and keeps page size', () => {
    const reset = resetQueryForTypeChange({
      limit: 50,
      offset: 700,
      ordering: 'catalogue_numbers_exact',
      selected_facets: ['repository_name_exact:Durham', 'type_exact:Charter'],
      dateParams: { min_date: '1100', max_date: '1200' },
      extraParams: { repository_name__not: 'York' },
    });

    expect(reset).toEqual({
      limit: 50, // page size preserved
      offset: 0, // page reset (no out-of-range page carried into the next type)
      ordering: null, // sort reset (a per-type sort field is invalid on another type)
      selected_facets: [],
      dateParams: {},
      extraParams: {},
    });
  });
});

describe('resolveFacetClick', () => {
  const BASE_STATE: QueryState = {
    limit: 20,
    offset: 20,
    ordering: null,
    selected_facets: ['repository_name_exact:Durham', 'type_exact:Charter'],
    dateParams: {},
  };

  it('prioritizes deselect over keyword fallback when arg is empty', () => {
    const result = resolveFacetClick({
      arg: '',
      action: { type: 'deselectFacet', facetKey: 'repository_name', value: 'Durham' },
      queryState: BASE_STATE,
      baseFacetURL: 'http://localhost:8000/api/v1/search/item-parts/facets',
    });

    expect(result.type).toBe('query');
    if (result.type !== 'query') return;
    expect(result.value.selected_facets).toEqual(['type_exact:Charter']);
    expect(result.value.offset).toBe(0);
  });

  it('applies merge date params and resets offset', () => {
    const result = resolveFacetClick({
      arg: 'http://localhost:8000/api/v1/search/item-parts/facets?min_date=1100&max_date=1200',
      action: { type: 'mergeDateParams' },
      queryState: BASE_STATE,
      baseFacetURL: 'http://localhost:8000/api/v1/search/item-parts/facets',
    });

    expect(result.type).toBe('query');
    if (result.type !== 'query') return;
    expect(result.value.dateParams).toEqual({ min_date: '1100', max_date: '1200' });
    expect(result.value.offset).toBe(0);
  });

  it('sets the hand date window and keeps the plain one', () => {
    const result = resolveFacetClick({
      arg: 'http://localhost:8000/api/v1/search/graphs/facets?hand_date__min_date=900&hand_date__max_date=1000',
      action: { type: 'mergeDateParams', field: 'hand_date' },
      queryState: {
        ...BASE_STATE,
        dateParams: { min_date: '1100', max_date: '1200', hand_date__min_date: '800' },
      },
      baseFacetURL: 'http://localhost:8000/api/v1/search/graphs/facets',
    });

    expect(result.type).toBe('query');
    if (result.type !== 'query') return;
    expect(result.value.dateParams).toEqual({
      min_date: '1100',
      max_date: '1200',
      hand_date__min_date: '900',
      hand_date__max_date: '1000',
    });
  });

  it('replaces previously selected value for the same facet key', () => {
    const result = resolveFacetClick({
      arg: '/unused',
      action: { type: 'selectFacet', facetKey: 'repository_name', value: 'St Andrews' },
      queryState: BASE_STATE,
      baseFacetURL: 'http://localhost:8000/api/v1/search/item-parts/facets',
    });

    expect(result.type).toBe('query');
    if (result.type !== 'query') return;
    expect(result.value.selected_facets).toEqual([
      'type_exact:Charter',
      'repository_name_exact:St Andrews',
    ]);
    expect(result.value.offset).toBe(0);
  });

  it('selectFacet clears a matching exclusion (include and exclude are mutually exclusive)', () => {
    const result = resolveFacetClick({
      arg: '/unused',
      action: { type: 'selectFacet', facetKey: 'repository_name', value: 'Durham' },
      queryState: {
        limit: 20,
        offset: 40,
        ordering: null,
        selected_facets: [],
        dateParams: {},
        extraParams: { repository_name__not: 'Durham', type__not: ['Brieve'] },
      },
      baseFacetURL: 'http://localhost:8000/api/v1/search/item-parts/facets',
    });

    expect(result.type).toBe('query');
    if (result.type !== 'query') return;
    expect(result.value.selected_facets).toEqual(['repository_name_exact:Durham']);
    // Its own exclusion is dropped; an unrelated exclusion survives.
    expect(result.value.extraParams).toEqual({ type__not: ['Brieve'] });
    expect(result.value.offset).toBe(0);
  });

  it('excludeFacet clears a matching inclusion (include and exclude are mutually exclusive)', () => {
    const result = resolveFacetClick({
      arg: '',
      action: { type: 'excludeFacet', facetKey: 'repository_name', value: 'Durham' },
      queryState: {
        limit: 20,
        offset: 40,
        ordering: null,
        selected_facets: ['repository_name_exact:Durham', 'type_exact:Charter'],
        dateParams: {},
        extraParams: {},
      },
      baseFacetURL: 'http://localhost:8000/api/v1/search/item-parts/facets',
    });

    expect(result.type).toBe('query');
    if (result.type !== 'query') return;
    // The Durham inclusion is removed; an unrelated inclusion is kept.
    expect(result.value.selected_facets).toEqual(['type_exact:Charter']);
    expect(result.value.extraParams).toEqual({ repository_name__not: 'Durham' });
    expect(result.value.offset).toBe(0);
  });

  it('removeExclusion drops the value from the __not list', () => {
    const result = resolveFacetClick({
      arg: '',
      action: { type: 'removeExclusion', facetKey: 'repository_name', value: 'Durham' },
      queryState: {
        limit: 20,
        offset: 40,
        ordering: null,
        selected_facets: [],
        dateParams: {},
        extraParams: { repository_name__not: ['Durham', 'York'] },
      },
      baseFacetURL: 'http://localhost:8000/api/v1/search/item-parts/facets',
    });

    expect(result.type).toBe('query');
    if (result.type !== 'query') return;
    expect(result.value.extraParams).toEqual({ repository_name__not: 'York' });
    expect(result.value.offset).toBe(0);
  });

  it('adds exclusion tags from extraParams', () => {
    const tags = buildActiveQueryTags({
      submittedKeyword: '',
      dateParams: {},
      selectedFacets: [],
      searchType: 'manuscripts',
      extraParams: { repository_name__not: ['A', 'B'] },
    });
    expect(tags.some((t) => t.exclude && t.value === 'A')).toBe(true);
    expect(tags.some((t) => t.exclude && t.value === 'B')).toBe(true);
  });

  it('titles the msDesc manuscript facets', () => {
    expect(formatFacetTitle('script', 'manuscripts')).toBe('Script');
    expect(formatFacetTitle('material', 'manuscripts')).toBe('Support Material');
    expect(formatFacetTitle('deco_type', 'manuscripts')).toBe('Decoration');
    expect(formatFacetTitle('origin_place', 'manuscripts')).toBe('Place of Origin');
    expect(formatFacetTitle('seal_type', 'manuscripts')).toBe('Seal');
    expect(formatFacetTitle('seal_material', 'manuscripts')).toBe('Seal Material');
  });

  it('returns noop for URL arg without facet options', () => {
    const result = resolveFacetClick({
      arg: '/search/manuscripts',
      action: undefined,
      queryState: BASE_STATE,
      baseFacetURL: 'http://localhost:8000/api/v1/search/item-parts/facets',
    });
    expect(result).toEqual({ type: 'noop' });
  });

  it('treats plain non-url arg as keyword only when no facet opts apply', () => {
    const result = resolveFacetClick({
      arg: 'DCD Misc. Ch. 624',
      action: undefined,
      queryState: BASE_STATE,
      baseFacetURL: 'http://localhost:8000/api/v1/search/item-parts/facets',
    });

    expect(result).toEqual({ type: 'keyword', value: 'DCD Misc. Ch. 624' });
  });
});

describe('item date tag name', () => {
  const dateParams = { min_date: '1100', max_date: '1200' };
  const tagLabels = (searchType: string, params: Record<string, string> = dateParams) =>
    buildActiveQueryTags({
      submittedKeyword: '',
      dateParams: params,
      selectedFacets: [],
      searchType,
      itemDateName: 'Manuscript Date',
    }).map((tag) => tag.label);

  it.each(['manuscripts', 'images', 'graphs', 'texts', 'clauses', 'people', 'places'])(
    "names the %s item date tag after the site's item date",
    (searchType) => {
      expect(tagLabels(searchType)).toEqual(['Manuscript Date: 1100 - 1200']);
    }
  );

  it('keeps the hand date tags under their own name, and Scribes off the item date', () => {
    expect(tagLabels('hands')).toEqual(['Hand Date: 1100 - 1200']);
    expect(tagLabels('scribes')).not.toContain('Manuscript Date: 1100 - 1200');
    expect(
      tagLabels('graphs', {
        ...dateParams,
        hand_date__min_date: '900',
        hand_date__max_date: '1000',
      })
    ).toEqual(['Manuscript Date: 1100 - 1200', 'Hand Date: 900 - 1000']);
  });
});

describe('hand date window on Graphs', () => {
  const dateParams = {
    min_date: '1100',
    max_date: '1200',
    hand_date__min_date: '900',
    hand_date__max_date: '1000',
    hand_date__at_most_or_least: 'at most',
    hand_date__date_diff: '20',
  };

  it('tags each date window under its own name', () => {
    const tags = buildActiveQueryTags({
      submittedKeyword: '',
      dateParams,
      selectedFacets: [],
      searchType: 'graphs',
    });

    expect(tags.map((tag) => [tag.facetKey, tag.label])).toEqual([
      ['__date__', 'Date: 1100 - 1200'],
      ['__date__:hand_date', 'Hand Date: 900 - 1000, at most 20'],
    ]);
    expect(formatFacetTitle('hand_date', 'graphs')).toBe('Hand Date');
  });

  it('removes only the window its tag names', () => {
    const state: QueryState = {
      limit: 20,
      offset: 40,
      ordering: null,
      selected_facets: [],
      dateParams,
    };

    const handDate = clearDateFilters(state, dateTagField('__date__:hand_date') ?? undefined);
    const plain = clearDateFilters(state, dateTagField('__date__') ?? undefined);

    expect(handDate.dateParams).toEqual({ min_date: '1100', max_date: '1200' });
    expect(handDate.offset).toBe(0);
    expect(plain.dateParams).toEqual({
      hand_date__min_date: '900',
      hand_date__max_date: '1000',
      hand_date__at_most_or_least: 'at most',
      hand_date__date_diff: '20',
    });
  });

  it('carries the hand date window through the URL as a date window', () => {
    const query = buildQueryString({
      limit: 20,
      offset: 0,
      ordering: null,
      selected_facets: [],
      dateParams,
    });
    const state = stateFromSearchParams(new URLSearchParams(query));

    expect(query).toContain('hand_date__min_date=900');
    expect(state.dateParams).toEqual(dateParams);
    expect(state.extraParams).toEqual({});
  });
});
