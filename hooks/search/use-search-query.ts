'use client';

import * as React from 'react';
import type { FacetClickAction } from '@/types/facets';
import type { ResultType } from '@/lib/search-types';
import {
  buildActiveQueryTags,
  clearAllFacetFilters,
  clearDateFilters,
  dateTagField,
  removeExclusionFromExtraParams,
  resolveFacetClick,
  withLimit,
  withOffset,
  type ActiveFacetTag,
  type QueryState,
} from '@/lib/search-query';
import { canonicalSortAttribute, formatOrdering, parseOrdering } from '@/lib/search-sort';

export function useSearchQuery(opts: {
  initialQueryState: QueryState;
  resultType: ResultType;
  baseFacetURL: string;
  submittedKeyword: string;
  setDraftKeyword: (value: string) => void;
  setSubmittedKeyword: (value: string) => void;
  handleClearKeyword: () => void;
  itemDateName?: string;
}) {
  const {
    initialQueryState,
    resultType,
    baseFacetURL,
    submittedKeyword,
    setDraftKeyword,
    setSubmittedKeyword,
    handleClearKeyword,
    itemDateName,
  } = opts;

  const [queryState, setQueryState] = React.useState<QueryState>(initialQueryState);

  const handleFacetClick = React.useCallback(
    (arg: string, action?: FacetClickAction) => {
      setQueryState((prev) => {
        const resolution = resolveFacetClick({ arg, action, queryState: prev, baseFacetURL });
        if (resolution.type === 'keyword') {
          setDraftKeyword(resolution.value);
          setSubmittedKeyword(resolution.value);
        }
        return resolution.type === 'query' ? resolution.value : prev;
      });
    },
    [baseFacetURL, setDraftKeyword, setSubmittedKeyword]
  );

  const handlePage = React.useCallback((page: number) => {
    setQueryState((prev) => withOffset(prev, (page - 1) * prev.limit));
  }, []);

  const handleLimitChange = React.useCallback((newLimit: number) => {
    setQueryState((prev) => withLimit(prev, newLimit));
  }, []);

  const handleClearAllFilters = React.useCallback(() => {
    setQueryState((prev) => clearAllFacetFilters(prev));
  }, []);

  const handleClearDateFiltersLocal = React.useCallback(() => {
    setQueryState((prev) => clearDateFilters(prev));
  }, []);

  const activeTags = React.useMemo<ActiveFacetTag[]>(() => {
    return buildActiveQueryTags({
      submittedKeyword,
      dateParams: queryState.dateParams,
      selectedFacets: queryState.selected_facets,
      searchType: resultType,
      extraParams: queryState.extraParams,
      itemDateName,
    });
  }, [
    submittedKeyword,
    queryState.dateParams,
    queryState.selected_facets,
    queryState.extraParams,
    resultType,
    itemDateName,
  ]);
  const activeFilterCount = activeTags.length;

  const handleRemoveTag = React.useCallback(
    (item: ActiveFacetTag) => {
      const specialRemovers: Record<string, () => void> = {
        __keyword__: handleClearKeyword,
      };
      const remove = specialRemovers[item.facetKey];
      if (remove) return remove();
      const dateField = dateTagField(item.facetKey);
      if (dateField) {
        setQueryState((prev) => clearDateFilters(prev, dateField));
        return;
      }
      if (item.exclude) {
        setQueryState((prev) => removeExclusionFromExtraParams(prev, item.facetKey, item.value));
        return;
      }
      handleFacetClick('', { type: 'deselectFacet', facetKey: item.facetKey, value: item.value });
    },
    [handleClearKeyword, handleFacetClick]
  );

  /** A click on a column heading: ascending first, then the other way on each further click. */
  const handleSort = React.useCallback((opts: { sortKey?: string }) => {
    if (!opts.sortKey) return;
    const attribute = canonicalSortAttribute(opts.sortKey);
    setQueryState((prev) => {
      const current = parseOrdering(prev.ordering);
      const descending = current.attribute === attribute && !current.descending;
      return { ...prev, ordering: formatOrdering(attribute, descending), offset: 0 };
    });
  }, []);

  /**
   * Set the sort outright, as opposed to `handleSort`'s toggle. Used by the
   * Sort-by dropdown, which is available in every view mode, including grid,
   * where there are no headers to click. `attribute: null` clears back to relevance.
   */
  const handleSortChange = React.useCallback(
    (next: { attribute: string | null; descending: boolean }) => {
      const attribute = next.attribute ? canonicalSortAttribute(next.attribute) : null;
      setQueryState((prev) => ({
        ...prev,
        ordering: attribute ? formatOrdering(attribute, next.descending) : null,
        // Re-sorting while stranded on page 7 shows a slice of the new order
        // that looks arbitrary; always land back on the first page.
        offset: 0,
      }));
    },
    []
  );

  return {
    queryState,
    setQueryState,
    activeTags,
    activeFilterCount,
    handleFacetClick,
    handlePage,
    handleLimitChange,
    handleClearAllFilters,
    handleClearDateFilters: handleClearDateFiltersLocal,
    handleRemoveTag,
    handleSort,
    handleSortChange,
  };
}
