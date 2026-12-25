'use client';

import { useEffect, useMemo, useRef } from 'react';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ResultType } from '@/lib/search-types';
import { type QueryState, withOffset } from '@/lib/search-query';
import {
  EMPTY_SEARCH_RESULT,
  getSearchBaseFacetUrl,
  getSearchResultsQueryOptions,
  type SearchResult,
} from '@/utils/fetch-facets';

export function useSearchResults(resultType: ResultType, queryState: QueryState, keyword: string) {
  const baseFacetURL = useMemo(() => getSearchBaseFacetUrl(resultType), [resultType]);

  const searchQuery = useMemo(
    () => getSearchResultsQueryOptions(resultType, queryState, keyword),
    [resultType, queryState, keyword]
  );

  const queryClient = useQueryClient();

  const query = useQuery<SearchResult>({
    queryKey: searchQuery.queryKey,
    queryFn: searchQuery.queryFn,
    enabled: !!searchQuery.apiUrl,
    staleTime: searchQuery.staleTime,
    refetchOnWindowFocus: false,
    placeholderData: keepPreviousData,
    // Say soon that the search is down; the default would keep the placeholders for 7 seconds.
    retry: 1,
  });

  // Prefetch next page when current page loads successfully
  const data = query.data;

  // `keepPreviousData` means `data` can still describe the PREVIOUS query key —
  // and after a result-type switch that is a different *index*, whose per-index
  // blocks (`ordering.options`, above all) name attributes the new index does not
  // have. Record which type the currently-rendered payload came from so callers
  // can ignore those blocks until the matching response lands.
  const settledResultType = useRef<ResultType | undefined>(undefined);
  if (!query.isPlaceholderData && data !== undefined) settledResultType.current = resultType;
  const dataResultType = query.isPlaceholderData ? settledResultType.current : resultType;

  const hasNextPage = data ? data.offset + data.limit < data.count : false;
  useEffect(() => {
    if (!hasNextPage || !data) return;
    const nextOffset = data.offset + data.limit;
    const nextState = withOffset(queryState, nextOffset);
    const nextQuery = getSearchResultsQueryOptions(resultType, nextState, keyword);
    queryClient.prefetchQuery({
      queryKey: nextQuery.queryKey,
      queryFn: nextQuery.queryFn,
      staleTime: nextQuery.staleTime,
    });
  }, [hasNextPage, data, queryState, resultType, keyword, queryClient]);

  return {
    baseFacetURL,
    apiUrl: searchQuery.apiUrl,
    data: data ?? EMPTY_SEARCH_RESULT,
    dataResultType,
    /** The search itself failed: there is no answer to show, not even an empty one. */
    loadFailed: query.isError && data === undefined,
    retry: query.refetch,
    isFetching: query.isFetching,
    // Not `isLoading`: that is false while a retry is paused (offline or hidden tab).
    isLoading: query.isPending,
    isPlaceholderData: query.isPlaceholderData,
  };
}
