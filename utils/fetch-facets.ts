import { API_BASE_URL } from '@/lib/api-fetch';
import { splitYearZero } from '@/lib/date-distribution';
import { env } from '@/lib/env';
import { SEARCH_RESULT_CONFIG, getDateFacet, type ResultType } from '@/lib/search-types';
import {
  buildApiUrl,
  normalizeKeyword,
  normalizeQueryState,
  type QueryState,
} from '@/lib/search-query';
import type { FacetData, FacetListItem } from '@/types/facets';

export type SearchResult = {
  facets: FacetData;
  results: unknown[];
  count: number;
  next: string | null;
  previous: string | null;
  limit: number;
  offset: number;
  ordering?: { current: string; options: Array<{ name: string; text: string; url: string }> };
  facetDistribution?: Record<string, Record<string, number>>;
  facetStats?: Record<string, Record<string, number>>;
};

type FacetBucket = {
  text?: unknown;
  label?: unknown;
  count?: unknown;
  value?: unknown;
  narrow_url?: unknown;
  href?: unknown;
};

function toNumberList(input: unknown): number[] {
  if (!Array.isArray(input)) return [];
  return input
    .map((entry) =>
      typeof entry === 'object' && entry != null ? (entry as { text?: unknown }).text : null
    )
    .filter((value): value is number => typeof value === 'number');
}

function toListItems(input: unknown): FacetListItem[] {
  if (!Array.isArray(input)) return [];
  return input.flatMap((entry): FacetListItem[] => {
    if (entry == null || typeof entry !== 'object') return [];
    const bucket = entry as FacetBucket;
    const rawLabel = bucket.text ?? bucket.label ?? '';
    const label = String(rawLabel).trim();
    if (!label) return [];
    const value = String(bucket.value ?? rawLabel).trim();
    return [
      {
        label,
        count: typeof bucket.count === 'number' ? bucket.count : 0,
        value,
        href: String(bucket.narrow_url ?? bucket.href ?? ''),
      },
    ];
  });
}

function normalizeFacets(fields: Record<string, unknown>): FacetData {
  const facets: FacetData = {};
  const minDates = toNumberList(fields.date_min);
  const maxDates = toNumberList(fields.date_max);

  if (minDates.length > 0 && maxDates.length > 0) {
    const min = minDates.reduce((acc, cur) => Math.min(acc, cur), minDates[0]);
    const max = maxDates.reduce((acc, cur) => Math.max(acc, cur), maxDates[0]);
    facets.text_date = {
      kind: 'range',
      range: [min, max],
      defaultValue: [min, max],
    };
  }

  for (const [key, value] of Object.entries(fields)) {
    if (key === 'date_min' || key === 'date_max' || key === 'text_date') continue;
    const items = toListItems(value);
    if (items.length > 0) {
      facets[key] = { kind: 'list', items };
    }
  }

  return facets;
}

export const EMPTY_SEARCH_RESULT: SearchResult = {
  facets: {},
  results: [],
  count: 0,
  next: null,
  previous: null,
  limit: 0,
  offset: 0,
};

const SEARCH_RESULTS_STALE_TIME_MS = 10_000;

export const searchKeys = {
  all: ['search'] as const,
  resultType: (resultType: ResultType) => [...searchKeys.all, resultType] as const,
  facets: (resultType: ResultType, url: string) =>
    [...searchKeys.resultType(resultType), 'facets', url] as const,
  dateBounds: (resultType: ResultType) =>
    [...searchKeys.resultType(resultType), 'date-bounds'] as const,
  globalSuggestions: (resultType: ResultType) =>
    [...searchKeys.all, 'global-suggestions', resultType] as const,
  suggestions: (path: string) => [...searchKeys.all, 'suggestions', path] as const,
} as const;

export function getSearchBaseFacetUrl(resultType: ResultType): string {
  return getSearchBaseFacetUrlForBase(resultType, API_BASE_URL);
}

function getSearchBaseFacetUrlForBase(resultType: ResultType, baseUrl: string): string {
  const apiSegment = SEARCH_RESULT_CONFIG[resultType].apiPath;
  return `${baseUrl}/api/v1/search/${apiSegment}/facets/`;
}

/** List endpoint — same filters as the facets endpoint but skips facet computation. */
export function getSearchBaseListUrl(resultType: ResultType): string {
  const apiSegment = SEARCH_RESULT_CONFIG[resultType].apiPath;
  return `${API_BASE_URL}/api/v1/search/${apiSegment}/`;
}

export function buildSearchRequestUrl(
  resultType: ResultType,
  queryState: QueryState,
  keyword: string,
  baseUrl = API_BASE_URL
): string {
  return buildApiUrl(
    getSearchBaseFacetUrlForBase(resultType, baseUrl),
    normalizeQueryState(queryState),
    normalizeKeyword(keyword)
  );
}

export function getSearchResultsQueryOptions(
  resultType: ResultType,
  queryState: QueryState,
  keyword: string,
  opts: { fetchBaseUrl?: string; keyBaseUrl?: string } = {}
) {
  const apiUrl = buildSearchRequestUrl(resultType, queryState, keyword, opts.fetchBaseUrl);
  const keyUrl = buildSearchRequestUrl(
    resultType,
    queryState,
    keyword,
    opts.keyBaseUrl ?? env.apiUrl
  );
  return {
    apiUrl,
    queryKey: searchKeys.facets(resultType, keyUrl),
    queryFn: async ({ signal }: { signal?: AbortSignal }) => {
      const response = await fetchFacetsAndResults(resultType, apiUrl, signal);
      return response ?? EMPTY_SEARCH_RESULT;
    },
    staleTime: SEARCH_RESULTS_STALE_TIME_MS,
  };
}

/** The earliest real year: records without one are indexed as year 0. */
function firstYear(min: number, distribution: Record<string, number> = {}): number {
  if (min !== 0) return min;
  const years = Object.keys(splitYearZero(distribution).years).map(Number);
  return years.length > 0 ? Math.min(...years) : min;
}

/** Convert Meilisearch facetDistribution + facetStats into "fields" shape for normalizeFacets. */
function meilisearchFacetsToFields(
  facetDistribution: Record<string, Record<string, number>> = {},
  facetStats: Record<string, Record<string, number>> = {}
): Record<string, unknown> {
  const fields: Record<string, unknown> = {};
  for (const [key, dist] of Object.entries(facetDistribution)) {
    fields[key] = Object.entries(dist).map(([text, count]) => ({ text, count }));
  }
  if (facetStats.date_min && typeof facetStats.date_min.min === 'number') {
    fields.date_min = [
      { text: firstYear(facetStats.date_min.min, facetDistribution.date_min) },
      { text: facetStats.date_min.max ?? facetStats.date_min.min },
    ];
  }
  if (facetStats.date_max && typeof facetStats.date_max.min === 'number') {
    fields.date_max = [
      { text: facetStats.date_max.min },
      { text: facetStats.date_max.max ?? facetStats.date_max.min },
    ];
  }
  return fields;
}

/**
 * Lightweight fetch that returns only the total count, skipping facet normalization.
 * Used by quick-stats tab queries where only the count is needed.
 */
export async function fetchCount(
  resultType: ResultType,
  url?: string,
  signal?: AbortSignal
): Promise<number> {
  const endpoint = url || getSearchBaseListUrl(resultType);
  try {
    const res = await fetch(endpoint, { cache: 'no-store', signal });
    if (!res.ok) return 0;
    const data = (await res.json()) as { total?: number; results?: unknown[] };
    return data.total ?? (Array.isArray(data.results) ? data.results.length : 0);
  } catch {
    return 0;
  }
}

export type DateBounds = [number, number];

export async function fetchDateBounds(
  resultType: ResultType,
  signal?: AbortSignal
): Promise<DateBounds | null> {
  const field = getDateFacet(resultType)?.field ?? 'date';
  const params = new URLSearchParams({
    limit: '1',
    facets: `${field}_min,${field}_max`,
    attributes_to_retrieve: 'id',
  });
  const res = await fetch(`${getSearchBaseFacetUrl(resultType)}?${params.toString()}`, {
    cache: 'no-store',
    signal,
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as Pick<SearchResult, 'facetStats' | 'facetDistribution'>;
  const min = data.facetStats?.[`${field}_min`]?.min;
  const max = data.facetStats?.[`${field}_max`]?.max;
  return typeof min === 'number' && typeof max === 'number'
    ? [firstYear(min, data.facetDistribution?.[`${field}_min`]), max]
    : null;
}

export function withFixedDateBounds(
  facets: FacetData,
  bounds: DateBounds | null,
  visibleFacets: readonly string[],
  facetKey = 'text_date'
): FacetData {
  if (!bounds || !visibleFacets.includes(facetKey)) return facets;
  return {
    ...facets,
    [facetKey]: { kind: 'range', range: bounds, defaultValue: bounds, full: true },
  };
}

export async function fetchFacetsAndResults(
  resultType: ResultType,
  url?: string,
  signal?: AbortSignal
): Promise<SearchResult | null> {
  const endpoint = url || getSearchBaseFacetUrl(resultType);

  const parsed = new URL(endpoint);
  const limit = parseInt(parsed.searchParams.get('limit') || '20', 10) || 20;
  const offset = parseInt(parsed.searchParams.get('offset') || '0', 10) || 0;

  let raw: unknown;
  try {
    const res = await fetch(endpoint, { cache: 'no-store', signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    raw = await res.json();
  } catch (e) {
    if ((e as DOMException)?.name === 'AbortError') return null;
    console.error('Fetch or JSON error:', e);
    return null;
  }

  type ApiResponse = {
    facetDistribution?: Record<string, Record<string, number>>;
    facetStats?: Record<string, Record<string, number>>;
    results?: unknown[];
    total?: number;
    next?: string | null;
    previous?: string | null;
    ordering?: SearchResult['ordering'];
  };
  const data = raw as ApiResponse;

  const results: unknown[] = Array.isArray(data.results) ? data.results : [];
  const count = data.total ?? results.length;
  const fields = meilisearchFacetsToFields(data.facetDistribution ?? {}, data.facetStats ?? {});

  const facets: FacetData = normalizeFacets(fields);
  return {
    facets,
    results,
    count,
    next: data.next ?? null,
    previous: data.previous ?? null,
    limit,
    offset,
    ordering: data.ordering,
    facetDistribution: data.facetDistribution ?? {},
    facetStats: data.facetStats ?? {},
  };
}
