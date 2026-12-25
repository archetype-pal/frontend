'use client';

import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { buildSearchRequestUrl, fetchFacetsAndResults, searchKeys } from '@/utils/fetch-facets';
import { DEFAULT_QUERY, getSuggestionsPool } from '@/lib/search-query';
import { API_BASE_URL } from '@/lib/api-fetch';
import { SEARCH_RESULT_CONFIG, type ResultType } from '@/lib/search-types';
import type { KeywordSuggestionItem } from '@/components/search/keyword-search-input';
import { useSiteFeatures } from '@/contexts/site-features-context';

type SearchContextType = {
  suggestionsPool: string[];
  setSuggestionsPool: (pool: string[]) => void;
  /** Restore the header autocomplete pool to the global (API-loaded) suggestions. */
  resetSuggestionsPool: () => void;
  /** Load a suggestions pool from the API so header autocomplete works from any page. */
  loadGlobalSuggestions: () => Promise<void>;
  getServerSuggestions: (query: string, types?: ResultType[]) => Promise<KeywordSuggestionItem[]>;
};

const SearchContext = React.createContext<SearchContextType | undefined>(undefined);

export function SearchProvider({ children }: { children: React.ReactNode }) {
  const [suggestionsPool, setSuggestionsPool] = React.useState<string[]>([]);
  const globalLoadRequestedRef = React.useRef(false);
  const globalPoolTypeRef = React.useRef<ResultType | null>(null);
  // The API-loaded global pool, kept separately from the active pool so a
  // page-derived override can be reverted to it without re-fetching. Also lets
  // loadGlobalSuggestions read "already loaded?" without depending on the active
  // pool's length (which page results churn through empty→N→empty).
  const globalPoolRef = React.useRef<string[]>([]);
  const queryClient = useQueryClient();
  const { enabledCategories } = useSiteFeatures();
  const defaultSearchType = enabledCategories[0] ?? null;

  const loadGlobalSuggestions = React.useCallback(async () => {
    if (!defaultSearchType) return;
    if (
      globalPoolTypeRef.current === defaultSearchType &&
      (globalPoolRef.current.length > 0 || globalLoadRequestedRef.current)
    ) {
      return;
    }
    globalLoadRequestedRef.current = true;
    const requestedType = defaultSearchType;
    const replacingType = globalPoolTypeRef.current !== requestedType;
    globalPoolTypeRef.current = requestedType;
    const url = buildSearchRequestUrl(requestedType, { ...DEFAULT_QUERY, limit: 100 }, '');
    try {
      const pool = await queryClient.fetchQuery({
        queryKey: searchKeys.globalSuggestions(requestedType),
        queryFn: async () => {
          const resp = await fetchFacetsAndResults(requestedType, url);
          return getSuggestionsPool(resp.results);
        },
        staleTime: 5 * 60_000,
      });
      if (globalPoolTypeRef.current !== requestedType) return;
      globalPoolRef.current = pool;
      setSuggestionsPool((prev) => (replacingType || prev.length === 0 ? pool : prev));
    } catch {
      // Suggestions are a help, not the search: without them the page still works.
    } finally {
      if (globalPoolTypeRef.current === requestedType) {
        globalLoadRequestedRef.current = false;
      }
    }
  }, [defaultSearchType, queryClient]);

  const resetSuggestionsPool = React.useCallback(() => {
    setSuggestionsPool(globalPoolRef.current);
  }, []);

  React.useEffect(() => {
    void loadGlobalSuggestions();
  }, [loadGlobalSuggestions]);

  const getServerSuggestions = React.useCallback(
    async (query: string, types?: ResultType[]) => {
      const normalized = query.trim();
      if (normalized.length < 2) return [];
      try {
        const params = new URLSearchParams({
          q: normalized,
          limit: '4',
        });
        if (types && types.length > 0) {
          // The suggest endpoint keys on the index URL segment (e.g. item-parts),
          // not the ResultType name (manuscripts) — use apiPath so scoped
          // suggestions work for manuscripts/images too, not just same-named types.
          params.set('types', types.map((type) => SEARCH_RESULT_CONFIG[type].apiPath).join(','));
        }
        const path = `/api/v1/search/suggest/?${params.toString()}`;

        const data = await queryClient.fetchQuery({
          queryKey: searchKeys.suggestions(path),
          queryFn: async () => {
            const res = await fetch(`${API_BASE_URL}${path}`, { cache: 'no-store' });
            if (!res.ok) return [] as KeywordSuggestionItem[];
            const json = (await res.json()) as {
              suggestions?: Record<
                string,
                Array<{ id: string | number; label: string; snippet?: string }>
              >;
            };
            const grouped = json.suggestions ?? {};
            const flattened: KeywordSuggestionItem[] = [];
            for (const [type, items] of Object.entries(grouped)) {
              for (const item of items) {
                const label = String(item.label || '').trim();
                if (!label) continue;
                flattened.push({
                  id: `${type}:${item.id}`,
                  label,
                  value: label,
                  type: type.replace('-', '_') as ResultType,
                  ...(item.snippet ? { snippet: item.snippet } : {}),
                });
              }
            }
            // Cap the real suggestions first, then append the catch-all CTA so
            // it is always retained within the 16-item budget (otherwise a broad
            // multi-type query with 16+ hits would push it past the slice).
            const top = flattened.slice(0, 15);
            if (top.length > 0) {
              top.push({
                id: `all:${normalized}`,
                label: `Search all for "${normalized}"`,
                value: normalized,
                type: 'all',
              });
            }
            return top;
          },
          staleTime: 30_000,
        });
        return data;
      } catch {
        return [];
      }
    },
    [queryClient]
  );

  const value = React.useMemo(
    () => ({
      suggestionsPool,
      setSuggestionsPool,
      resetSuggestionsPool,
      loadGlobalSuggestions,
      getServerSuggestions,
    }),
    [suggestionsPool, resetSuggestionsPool, loadGlobalSuggestions, getServerSuggestions]
  );
  return <SearchContext.Provider value={value}>{children}</SearchContext.Provider>;
}

export function useSearchContext() {
  const ctx = React.useContext(SearchContext);
  if (ctx === undefined) {
    throw new Error('useSearchContext must be used within a SearchProvider');
  }
  return ctx;
}
