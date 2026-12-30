'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { GitCompare, PanelLeftClose, PanelLeftOpen, SearchX } from 'lucide-react';
import { hasTablePreview, ResultsTable } from '@/components/search/results-table';
import { SearchGrid } from '@/components/search/search-grid';
import { DynamicFacets } from '@/components/filters/dynamic-facets';
import { ActiveFacetTags } from '@/components/filters/active-facet-tags';
import { ResultTypeToggle } from '@/components/search/result-type-toggle';
import { SearchActionsMenu } from '@/components/search/search-actions-menu';
import { ViewSwitcher } from '@/components/search/view-switcher';
import { SortControl } from '@/components/search/sort-control';
import { ThumbnailSizeControl } from '@/components/search/thumbnail-size-control';
import { useThumbnailSize } from '@/hooks/search/use-thumbnail-size';
import { SearchKeywordBar } from '@/components/search/search-keyword-bar';
import { type ResultType } from '@/lib/search-types';
import { resolveResultTypeLabel } from '@/lib/search-label-helpers';
import { useModelLabels } from '@/contexts/model-labels-context';
import { DataPagination } from '@/components/ui/data-pagination';
import { PAGE_SIZE_OPTIONS } from '@/lib/pagination';
import type { ResultMap } from '@/types/search';
import {
  clearAllFacetFilters,
  clearDateFilters,
  dateTagField,
  removeExclusionFromExtraParams,
} from '@/lib/search-query';
const SearchTimelineView = React.lazy(() =>
  import('@/components/search/search-timeline-view').then((m) => ({
    default: m.SearchTimelineView,
  }))
);
const SearchDistributionPanel = React.lazy(() =>
  import('@/components/search/search-distribution-panel').then((m) => ({
    default: m.SearchDistributionPanel,
  }))
);
import { AdvancedSearchPanel } from '@/components/search/advanced-search-panel';
import { MobileFilterSheet } from '@/components/search/mobile-filter-sheet';
import { FieldVisibilityMenu } from '@/components/search/field-visibility-menu';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import {
  SearchFacetsSkeleton,
  SearchResultsSkeleton,
} from '@/components/search/search-loading-skeleton';
import { useAuth } from '@/contexts/auth-context';
import { useSiteFeatures } from '@/contexts/site-features-context';
import { toast } from 'sonner';
import { GraphSelectionToolbar } from '@/components/search/graph-selection-toolbar';
import { useGraphEditFlow } from '@/hooks/search/use-graph-edit-flow';
import { AnnotationEditDialog } from '@/components/manuscript/annotation-edit-dialog';
import type { BackendGraph } from '@/services/annotations';
import { cn } from '@/lib/utils';
import { useSearchPageState } from '@/hooks/search/use-search-page-state';
import { useManuscriptCompareSelection } from '@/hooks/search/use-manuscript-compare-selection';
import { manuscriptToCompareItem } from '@/lib/manuscript-compare';
import { useCompareStore, MAX_COMPARE_ITEMS } from '@/stores/compare-store';
import type { ManuscriptListItem } from '@/types/search';
import { useShowThumbnails } from '@/hooks/search/use-show-thumbnails';
import { ThumbnailToggle } from '@/components/search/thumbnail-toggle';
import { useTranslations } from 'next-intl';

type ResultListItem = ResultMap[ResultType];

const EXPLORE_PAGE_SIZE_OPTIONS = [10, ...PAGE_SIZE_OPTIONS];

export function SearchPage({ resultType: initialType }: { resultType?: ResultType } = {}) {
  const t = useTranslations('search');
  const tCommon = useTranslations('common');
  const s = useSearchPageState(initialType);
  const [thumbnailSize, setThumbnailSize] = useThumbnailSize();
  const [showThumbnails, setShowThumbnails] = useShowThumbnails();
  const { getLabel } = useModelLabels();
  const { user } = useAuth();
  const canAnnotate = Boolean(user?.capabilities?.annotate);
  const typeLabel = resolveResultTypeLabel(s.resultType, getLabel);
  const activeCount = s.countsByType[s.resultType];
  // How much of the corpus the Texts tab covers: only true while nothing narrows the texts.
  const textTypes = s.awaitingResults ? undefined : s.data.facetDistribution?.text_type;
  const manuscriptCount = s.countsByType.manuscripts;
  const showTextCoverage =
    s.resultType === 'texts' &&
    textTypes !== undefined &&
    !!manuscriptCount &&
    !s.submittedKeyword &&
    !s.advancedSearch.enabled &&
    s.activeFilterCount === 0 &&
    Object.keys(s.queryState.extraParams ?? {}).length === 0;
  const router = useRouter();
  const { isSectionEnabled, getCategoryConfig } = useSiteFeatures();
  const { textDisplay } = getCategoryConfig(s.resultType);
  const addToCompare = useCompareStore((state) => state.addItem);
  const isInCompare = useCompareStore((state) => state.isInCompare);
  const manuscriptSelectionResetKey = `${s.resultType}|${s.submittedKeyword}|${JSON.stringify(
    s.queryState.selected_facets
  )}|${s.queryState.offset}`;
  const manuscriptSelection = useManuscriptCompareSelection(manuscriptSelectionResetKey);
  const compareEnabled = s.resultType === 'manuscripts' && isSectionEnabled('compare');

  const handleCompareSelected = () => {
    const selected = (s.filtered as ManuscriptListItem[]).filter((item) =>
      manuscriptSelection.isSelected(item.id)
    );
    // addItem() returns false both for a duplicate and for a full store; tell
    // them apart so an already-staged pick doesn't read as "Compare is full".
    let added = 0;
    let alreadyStaged = 0;
    for (const item of selected) {
      if (isInCompare(item.id)) {
        alreadyStaged += 1;
      } else if (addToCompare(manuscriptToCompareItem(item))) {
        added += 1;
      }
    }
    const rejected = selected.length - added - alreadyStaged;
    if (rejected > 0) {
      toast.error(t('compareAction.atCapTitle'), {
        description: t('compareAction.atCapDescription', { max: MAX_COMPARE_ITEMS }),
      });
    } else if (alreadyStaged > 0) {
      toast.info(t('compareAction.alreadyStaged', { count: alreadyStaged }));
    }
    if (added + alreadyStaged > 0) {
      manuscriptSelection.clear();
      router.push('/compare');
    }
  };

  const [graphOverrides, setGraphOverrides] = React.useState<Record<number, BackendGraph>>({});
  const [deletedGraphIds, setDeletedGraphIds] = React.useState<Set<number>>(() => new Set());

  // Deliberately excludes offset/limit/ordering: paging, changing page size, or
  // re-sorting doesn't change *which* graphs match, only how the same matched
  // set is sliced/ordered — resetting the overlays on those would silently
  // undo a delete/edit the moment the user pages away and back.
  const queryFingerprint = `${s.resultType}:${s.submittedKeyword}:${JSON.stringify({
    selected_facets: s.queryState.selected_facets,
    dateParams: s.queryState.dateParams,
    extraParams: s.queryState.extraParams,
  })}`;
  const [prevQueryFingerprint, setPrevQueryFingerprint] = React.useState(queryFingerprint);
  if (prevQueryFingerprint !== queryFingerprint) {
    setPrevQueryFingerprint(queryFingerprint);
    setGraphOverrides({});
    setDeletedGraphIds(new Set());
  }

  const editFlow = useGraphEditFlow({
    onGraphDeleted: (id) => {
      s.selection.remove(id);
      setDeletedGraphIds((prev) => new Set(prev).add(id));
      setGraphOverrides((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    },
  });

  const visibleFiltered = React.useMemo(() => {
    if (deletedGraphIds.size === 0) return s.filtered;
    return s.filtered.filter((item) => {
      const candidate = item as { id?: number };
      if (candidate.id == null) return true;
      return !deletedGraphIds.has(candidate.id);
    });
  }, [s.filtered, deletedGraphIds]);

  // Only the table and grid page through results: the aggregate views have nothing to page.
  const hasPager = s.viewMode === 'table' || s.viewMode === 'grid';

  const handleClearSelection = React.useCallback(() => {
    s.selection.clear();
  }, [s.selection]);

  // A single "Edit selected" batch does N parallel PATCHes plus a chunked
  // id__in hydration fetch — cap how large one batch can get, regardless of
  // how many individual clicks or page-selections accumulated it (selection
  // persists across pages).
  const MAX_SELECTION = 1000;

  const toggleSelectionCapped = React.useCallback(
    (id: number) => {
      if (!s.selection.selected.has(id) && s.selection.selected.size >= MAX_SELECTION) {
        toast.error(t('selectionCapReached', { max: MAX_SELECTION }));
        return;
      }
      s.selection.toggle(id);
    },
    [s.selection, t]
  );

  const addManySelectionCapped = React.useCallback(
    (ids: number[]) => {
      const current = s.selection.selected;
      const room = MAX_SELECTION - current.size;
      if (room <= 0) {
        toast.error(t('selectionCapReached', { max: MAX_SELECTION }));
        return;
      }
      const newIds = ids.filter((id) => !current.has(id));
      if (newIds.length > room) toast.error(t('selectionCapReached', { max: MAX_SELECTION }));
      s.selection.addMany(newIds.slice(0, room));
    },
    [s.selection, t]
  );

  const pageGraphIds = React.useMemo(
    () =>
      visibleFiltered
        .map((item) => (item as { id?: number }).id)
        .filter((id): id is number => id != null),
    [visibleFiltered]
  );

  const handleSelectAllOnPage = React.useCallback(() => {
    addManySelectionCapped(pageGraphIds);
  }, [pageGraphIds, addManySelectionCapped]);

  const handleUnselectAllOnPage = React.useCallback(() => {
    s.selection.removeMany(pageGraphIds);
  }, [pageGraphIds, s.selection]);

  // Selection persists across pages, so it can be larger (or smaller, after a
  // filter/delete) than this page's own item count — comparing sizes doesn't
  // tell you whether *this page's* items are selected. Check membership of
  // this page's actual ids instead.
  const allOnPageSelected =
    pageGraphIds.length > 0 && pageGraphIds.every((id) => s.selection.selected.has(id));

  // Deliberately doesn't re-check filter membership on edit (unlike delete,
  // above): an edit only changes whether this row still matches the active
  // filter, which the search index should answer — not a per-facet guess here.
  const handleGraphSaved = React.useCallback((updatedGraph: BackendGraph) => {
    setGraphOverrides((prev) => ({ ...prev, [updatedGraph.id]: updatedGraph }));
  }, []);

  const asideRef = React.useRef<HTMLElement>(null);
  React.useEffect(() => {
    const aside = asideRef.current;
    if (!aside) return;
    const desktop = window.matchMedia('(min-width: 768px)');
    let frame = 0;
    // Batch to one layout read per frame; below md the aside is hidden.
    const fit = () => {
      if (frame || !desktop.matches) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        aside.style.height = `${document.documentElement.clientHeight - aside.getBoundingClientRect().top}px`;
      });
    };
    const observer = new ResizeObserver(fit);
    document.querySelectorAll('header').forEach((header) => observer.observe(header));
    window.addEventListener('scroll', fit, { passive: true });
    window.addEventListener('resize', fit);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('scroll', fit);
      window.removeEventListener('resize', fit);
    };
  }, []);

  return (
    <div className="flex min-h-[calc(100dvh-var(--site-header-h,0px))] flex-col bg-background">
      {/* Keep this above the sticky table header (z-10) so search dropdowns can overlap results. */}
      <header className="relative z-20 flex shrink-0 flex-col gap-2.5 border-b border-border bg-card px-3 py-2.5 shadow-[0_1px_0_rgba(0,0,0,0.02)] after:pointer-events-none after:absolute after:inset-x-0 after:-bottom-px after:h-px after:bg-gradient-to-r after:from-transparent after:via-accent/50 after:to-transparent sm:px-5">
        <h1 className="sr-only">
          {s.loadFailed
            ? t('loadFailed')
            : t('srHeading', { typeLabel, count: activeCount ?? s.resultCount })}
        </h1>
        {/* Row 1: result count · the single keyword search · view / sort / actions */}
        <div className="flex items-center gap-3 sm:gap-4">
          <div
            className="shrink-0"
            title={
              s.loadFailed
                ? undefined
                : t('resultCountTitle', { typeLabel, count: activeCount ?? s.resultCount })
            }
          >
            <div className="flex items-baseline gap-2 whitespace-nowrap">
              {/* min-w reserves the 6-digit worst case ("999,999") so the row
                  doesn't reflow when switching result types changes the count width. */}
              {/* Same number as the active tab's badge, which stays known
                  through a type switch while the new results load. */}
              {s.loadFailed ? null : activeCount === undefined ? (
                <Skeleton className="h-7 w-[6.3ch] font-display text-[1.65rem] font-semibold sm:h-9 sm:text-[2.4rem]" />
              ) : (
                <span className="inline-block min-w-[6.3ch] text-right font-display text-[1.65rem] font-semibold leading-none tracking-tight tabular-nums text-primary sm:text-[2.4rem]">
                  {activeCount.toLocaleString()}
                </span>
              )}
              <span className="sr-only">{t('results')}</span>
            </div>
          </div>
          <div className="min-w-0 flex-1">
            {s.advancedSearch.enabled ? (
              // While advanced search is on the free-text box lives inside the
              // Advanced search panel; keep the slot so the row layout holds.
              <p className="hidden text-xs italic text-muted-foreground md:block">
                {t('freeTextMoved')}
              </p>
            ) : (
              <SearchKeywordBar
                searchType={s.resultType}
                value={s.draftKeyword}
                onChange={s.setDraftKeyword}
                onSubmit={s.setSubmittedKeyword}
                exactPhrase={s.exactPhraseKeyword}
                onExactPhraseChange={s.setExactPhraseKeyword}
                className="hidden md:block md:max-w-xs 2xl:max-w-lg"
                inputClassName="h-9 bg-background"
              />
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {/* Sort works in every view, not just by clicking table headers —
                grid is where the sort was most missed (frontend#67). */}
            <SortControl
              ordering={s.sortOrdering}
              value={s.queryState.ordering}
              onChange={s.handleSortChange}
              resultType={s.resultType}
              className="hidden md:inline-flex"
            />
            <ViewSwitcher
              viewMode={s.viewMode}
              setViewMode={s.setViewMode}
              showGridToggle={s.showGridToggle}
              showTimelineToggle={s.showTimelineToggle}
              showDistributionToggle={s.showDistributionToggle}
              hasTimelineData={s.hasTimelineData}
              distributionEnabled={s.distributionEnabled}
              className="hidden md:inline-flex"
            />
            <div className="md:hidden">
              <MobileFilterSheet
                activeFilterCount={s.activeFilterCount}
                onClearAll={() => {
                  s.setMobileQueryDraft((prev) => clearAllFacetFilters(prev));
                  s.setMobileKeywordDraft('');
                }}
                onApply={() => {
                  let kw = s.mobileKeywordDraft.trim();
                  if (
                    s.exactPhraseKeyword &&
                    kw &&
                    !(kw.startsWith('"') && kw.endsWith('"')) &&
                    !(kw.startsWith("'") && kw.endsWith("'"))
                  ) {
                    kw = `"${kw.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
                  }
                  s.setQueryState(s.mobileQueryDraft);
                  s.setDraftKeyword(s.mobileKeywordDraft);
                  s.setSubmittedKeyword(kw);
                }}
              >
                <DynamicFacets
                  facets={s.awaitingResults ? {} : s.facets}
                  searchType={s.resultType}
                  keyword={s.mobileKeywordDraft}
                  activeTags={s.mobileActiveTags}
                  onKeywordChange={s.setMobileKeywordDraft}
                  onKeywordSubmit={s.setMobileKeywordDraft}
                  exactPhrase={s.exactPhraseKeyword}
                  onExactPhraseChange={s.setExactPhraseKeyword}
                  onRemoveTag={(item) => {
                    if (item.facetKey === '__keyword__') {
                      s.setMobileKeywordDraft('');
                      return;
                    }
                    const dateField = dateTagField(item.facetKey);
                    if (dateField) {
                      s.setMobileQueryDraft((prev) => clearDateFilters(prev, dateField));
                      return;
                    }
                    if (item.exclude) {
                      s.setMobileQueryDraft((prev) =>
                        removeExclusionFromExtraParams(prev, item.facetKey, item.value)
                      );
                      return;
                    }
                    s.handleMobileFacetClick('', {
                      type: 'deselectFacet',
                      facetKey: item.facetKey,
                      value: item.value,
                    });
                  }}
                  selectedFacets={s.mobileQueryDraft.selected_facets}
                  dateParams={s.mobileQueryDraft.dateParams}
                  onClearAllFilters={() =>
                    s.setMobileQueryDraft((prev) => clearAllFacetFilters(prev))
                  }
                  onFacetClick={s.handleMobileFacetClick}
                  baseFacetURL={s.baseFacetURL}
                  visibleFacets={s.categoryConfig.visibleFacets}
                  activeFilterCount={s.mobileActiveTags.length}
                  keywordInputId="search-keyword-input-mobile"
                />
              </MobileFilterSheet>
            </div>
            {compareEnabled && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="shrink-0"
                disabled={manuscriptSelection.count === 0}
                onClick={handleCompareSelected}
                aria-label={t('compareAction.button', { count: manuscriptSelection.count })}
              >
                <GitCompare className="mr-1.5 h-4 w-4" />
                {/* A phone has no room for the word beside the other buttons. */}
                <span className="sm:hidden">{manuscriptSelection.count}</span>
                <span className="hidden sm:inline">
                  {t('compareAction.button', { count: manuscriptSelection.count })}
                </span>
              </Button>
            )}
            <SearchActionsMenu
              triggerId="search-actions-trigger"
              keyword={s.submittedKeyword}
              filterCount={s.activeFilterCount}
              resultCount={s.loadFailed ? undefined : (activeCount ?? s.resultCount)}
              viewMode={s.viewMode}
              setViewMode={s.setViewMode}
              showGridToggle={s.showGridToggle}
              showTimelineToggle={s.showTimelineToggle}
              showDistributionToggle={s.showDistributionToggle}
              hasTimelineData={s.hasTimelineData}
              distributionEnabled={s.distributionEnabled}
              advancedEnabled={s.advancedSearch.enabled}
              onToggleAdvanced={() =>
                s.setAdvancedSearch((prev) => ({ ...prev, enabled: !prev.enabled }))
              }
              handleExport={s.handleExport}
              handleFormattedExport={s.handleFormattedExport}
              exportBusy={s.exportBusy}
              resultType={s.resultType}
              isResearcher={s.visibility.isResearcher}
              ordering={s.sortOrdering}
              sortValue={s.queryState.ordering}
              onSortChange={s.handleSortChange}
            />
          </div>
        </div>
        {/* Row 2: the filters-panel toggle and the result-type tabs, with the
            annotating-mode switch, thumbnail controls and field configuration
            right-aligned on the same line. */}
        <div className="flex min-w-0 items-center gap-3">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="hidden h-8 w-8 shrink-0 text-muted-foreground hover:bg-muted hover:text-foreground md:inline-flex"
            aria-label={s.filtersSidebarCollapsed ? t('filtersShow') : t('filtersHide')}
            title={s.filtersSidebarCollapsed ? t('filtersShowHint') : t('filtersHideHint')}
            onClick={s.toggleFiltersSidebar}
          >
            {s.filtersSidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </Button>
          <div className="min-w-0 flex-1">
            <ResultTypeToggle
              selectedType={s.resultType}
              onChange={s.handleResultTypeChange}
              enabledTypes={s.enabledCategories}
              counts={s.countsByType}
            />
          </div>
          {s.resultType === 'graphs' && canAnnotate && (
            <div className="flex items-center gap-2">
              <Label
                htmlFor="annotating-mode-toggle"
                className="cursor-pointer select-none text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                {tCommon('editingMode')}
              </Label>
              <Switch
                id="annotating-mode-toggle"
                checked={s.annotatingMode}
                onCheckedChange={s.setAnnotatingMode}
                title={t('editingModeHint')}
              />
            </div>
          )}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Sizes whatever thumbnail the current view draws: the grid's
                cards, and the region crop the table renders under each row. */}
            {showThumbnails &&
              (s.viewMode === 'grid' ||
                (s.viewMode === 'table' && hasTablePreview(s.resultType))) && (
                <ThumbnailSizeControl
                  size={thumbnailSize}
                  onChange={setThumbnailSize}
                  className="hidden shrink-0 sm:inline-flex"
                />
              )}
            {/* Only grid view, and the table views that actually render a
                thumbnail row, have anything for this to hide. */}
            {(s.viewMode === 'grid' ||
              (s.viewMode === 'table' && hasTablePreview(s.resultType))) && (
              <ThumbnailToggle
                showThumbnails={showThumbnails}
                onChange={setShowThumbnails}
                className="hidden shrink-0 sm:inline-flex"
              />
            )}
            {s.visibility.isResearcher && (
              <FieldVisibilityMenu
                resultType={s.resultType}
                visibleColumns={s.visibility.visibleColumns}
                visibleFacets={s.visibility.visibleFacets}
                availableColumns={s.visibility.availableColumns}
                availableFacets={s.visibility.availableFacets}
                onColumnsChange={s.visibility.setVisibleColumns}
                onFacetsChange={s.visibility.setVisibleFacets}
                onReset={s.visibility.resetToDefault}
              />
            )}
          </div>
        </div>
      </header>

      <div className="flex flex-1 items-start">
        <aside
          ref={asideRef}
          id="search-filters-aside"
          aria-hidden={s.filtersSidebarCollapsed}
          className={cn(
            // Sticky sidebar: stays beside the results below the site header,
            // scrolling internally when the facet list is tall.
            'hidden border-r border-border bg-background transition-[width,opacity,border-color] duration-200 ease-out md:flex md:flex-col md:self-start md:sticky md:top-[var(--site-header-h,0px)] md:max-h-[calc(100dvh-var(--site-header-h,0px))]',
            s.filtersSidebarCollapsed
              ? 'md:pointer-events-none md:w-0 md:min-w-0 md:overflow-hidden md:border-transparent md:p-0 md:opacity-0'
              : 'md:w-64 md:shrink-0 md:overflow-y-auto md:overscroll-contain md:px-3 md:py-3'
          )}
        >
          {s.awaitingResults ? (
            <SearchFacetsSkeleton />
          ) : Object.keys(s.facets).length > 0 ? (
            <DynamicFacets
              facets={s.facets}
              searchType={s.resultType}
              keyword={s.draftKeyword}
              activeTags={s.activeTags}
              onKeywordChange={s.setDraftKeyword}
              onKeywordSubmit={s.setSubmittedKeyword}
              exactPhrase={s.exactPhraseKeyword}
              onExactPhraseChange={s.setExactPhraseKeyword}
              onRemoveTag={s.handleRemoveTag}
              selectedFacets={s.queryState.selected_facets}
              dateParams={s.queryState.dateParams}
              onClearAllFilters={s.handleClearAllFilters}
              onFacetClick={s.handleFacetClick}
              baseFacetURL={s.baseFacetURL}
              visibleFacets={s.categoryConfig.visibleFacets}
              activeFilterCount={s.activeFilterCount}
              density="sidebar"
              hideActiveTags
              hideKeyword
            />
          ) : s.loadFailed ? null : (
            <div className="text-sm text-muted-foreground">{t('noFilters')}</div>
          )}
        </aside>

        <main
          ref={s.resultsRef}
          className="flex min-w-0 flex-1 scroll-mt-[var(--site-header-h,0px)] flex-col"
        >
          {/* Active-filters bar — full-width strip above the results. */}
          {s.activeFilterCount > 0 && (
            <div className="border-b border-border/70 bg-background px-3 py-2 sm:px-4">
              <ActiveFacetTags
                items={s.activeTags}
                title={t('activeFiltersCount', { count: s.activeFilterCount })}
                className="px-0"
                onRemove={s.handleRemoveTag}
                onClearAll={s.handleClearAllFilters}
              />
            </div>
          )}
          {showTextCoverage && (
            <p className="border-b border-border/70 bg-background px-3 py-2 text-sm text-muted-foreground tabular-nums sm:px-4">
              {/* Until the new results arrive, the figures are still the last query's. */}
              {s.isPlaceholderData
                ? '\u00a0'
                : t('textCoverage', {
                    transcribed: textTypes.Transcription ?? 0,
                    translated: textTypes.Translation ?? 0,
                    total: manuscriptCount,
                  })}
            </p>
          )}
          <div className="flex flex-col">
            {s.isFetching && !s.isLoading && (
              <div className="h-0.5 w-full overflow-hidden">
                <div className="h-full w-1/3 animate-[search-sweep_1.1s_ease-in-out_infinite] bg-gradient-to-r from-transparent via-accent to-transparent" />
              </div>
            )}
            {s.advancedSearch.enabled && (
              <div className="border-b border-border/70 px-3 py-3">
                <AdvancedSearchPanel
                  resultType={s.resultType}
                  value={s.advancedSearch}
                  onChange={s.setAdvancedSearch}
                  facetDistribution={s.awaitingResults ? undefined : s.data.facetDistribution}
                  keyword={s.draftKeyword}
                  onKeywordChange={s.setDraftKeyword}
                  onKeywordSubmit={s.setSubmittedKeyword}
                  exactPhrase={s.exactPhraseKeyword}
                  onExactPhraseChange={s.setExactPhraseKeyword}
                />
              </div>
            )}
            {/* Table view renders flush (its sticky header carries the divider);
                the other views get their own padding. */}
            <div className={cn('flex min-w-0 flex-col', s.viewMode !== 'table' && 'p-3')}>
              {s.resultType === 'graphs' && s.annotatingMode && canAnnotate && (
                <GraphSelectionToolbar
                  selectedCount={s.selection.selected.size}
                  pageCount={pageGraphIds.length}
                  allOnPageSelected={allOnPageSelected}
                  onClearSelection={handleClearSelection}
                  onSelectAllOnPage={handleSelectAllOnPage}
                  onUnselectAllOnPage={handleUnselectAllOnPage}
                  onEditSelected={() => editFlow.startEdit(Array.from(s.selection.selected))}
                  isHydrating={editFlow.isHydrating}
                />
              )}
              {s.awaitingResults ? (
                <SearchResultsSkeleton grid={s.viewMode === 'grid'} />
              ) : s.loadFailed ? (
                <section role="alert" className="flex flex-col items-center px-6 py-16 text-center">
                  <h3 className="font-display text-2xl font-semibold tracking-tight text-foreground">
                    {t('loadFailed')}
                  </h3>
                  <p className="mt-2 max-w-sm text-sm text-muted-foreground">
                    {t('loadFailedHint')}
                  </p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-5"
                    onClick={() => void s.retry()}
                    disabled={s.isFetching}
                  >
                    {tCommon('tryAgain')}
                  </Button>
                </section>
              ) : visibleFiltered.length > 0 ? (
                s.viewMode === 'table' ? (
                  <ResultsTable
                    resultType={s.resultType}
                    results={visibleFiltered as ResultListItem[]}
                    ordering={s.sortOrdering}
                    onSort={s.handleSort}
                    highlightKeyword={s.submittedKeyword}
                    visibleColumns={s.categoryConfig.visibleColumns}
                    isFetching={s.isFetching}
                    manuscriptSelection={compareEnabled ? manuscriptSelection : undefined}
                    showThumbnails={showThumbnails}
                    thumbnailSize={thumbnailSize}
                    textDisplay={textDisplay}
                  />
                ) : s.viewMode === 'timeline' ? (
                  <React.Suspense
                    fallback={
                      <div className="flex items-center justify-center py-20 text-sm text-muted-foreground">
                        {t('loadingTimeline')}
                      </div>
                    }
                  >
                    <SearchTimelineView
                      dateDistribution={s.timelineDistribution}
                      onApplyRange={(min, max) =>
                        s.setQueryState((prev) => ({
                          ...prev,
                          dateParams: {
                            ...prev.dateParams,
                            min_date: String(min),
                            max_date: String(max),
                          },
                          offset: 0,
                        }))
                      }
                    />
                  </React.Suspense>
                ) : s.viewMode === 'distribution' ? (
                  <React.Suspense
                    fallback={
                      <div className="flex items-center justify-center py-20 text-sm text-muted-foreground">
                        {t('loadingCharts')}
                      </div>
                    }
                  >
                    <SearchDistributionPanel
                      byDate={s.graphDistributionQuery.data?.facetDistribution?.date_min}
                      byRepository={
                        s.graphDistributionQuery.data?.facetDistribution?.repository_name
                      }
                      byHand={s.graphDistributionQuery.data?.facetDistribution?.hand_name}
                      byComponentFeature={
                        s.graphDistributionQuery.data?.facetDistribution?.component_features
                      }
                      isLoading={s.graphDistributionQuery.isFetching}
                      errorMessage={
                        s.graphDistributionQuery.isError ? t('distributionError') : null
                      }
                    />
                  </React.Suspense>
                ) : (
                  <SearchGrid
                    results={visibleFiltered as Parameters<typeof SearchGrid>[0]['results']}
                    resultType={s.resultType}
                    highlightKeyword={s.submittedKeyword}
                    isFetching={s.isFetching}
                    thumbnailSize={thumbnailSize}
                    annotatingMode={s.annotatingMode && canAnnotate}
                    selectedIds={s.selection.selected}
                    onToggleSelect={toggleSelectionCapped}
                    onSelectMany={addManySelectionCapped}
                    onEditOne={(id) => editFlow.startEdit([id])}
                    onDeleteOne={editFlow.deleteOne}
                    graphOverrides={graphOverrides}
                    manuscriptSelection={compareEnabled ? manuscriptSelection : undefined}
                    showThumbnails={showThumbnails}
                    textDisplay={textDisplay}
                  />
                )
              ) : s.data.count > 0 && s.queryState.offset >= s.data.count && hasPager ? (
                // Past the last page: the pager below is moving to the last page.
                <SearchResultsSkeleton grid={s.viewMode === 'grid'} />
              ) : (
                <section className="flex animate-[search-rise_0.4s_ease-out] flex-col items-center px-6 py-16 text-center">
                  <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-full border border-border bg-muted/50 text-muted-foreground/70">
                    <SearchX className="h-6 w-6" />
                  </div>
                  <h3 className="font-display text-2xl font-semibold tracking-tight text-foreground">
                    {t('noResults')}
                  </h3>
                  <p className="mt-2 max-w-sm text-sm text-muted-foreground">
                    {s.submittedKeyword
                      ? t('noResultsKeyword', {
                          typeLabel: typeLabel.toLowerCase(),
                          keyword: s.submittedKeyword,
                        })
                      : t('noResultsFilters', { typeLabel: typeLabel.toLowerCase() })}
                  </p>
                  <div className="ornament-divider mt-6 w-44 text-border" aria-hidden />
                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    {s.activeFilterCount > 0 && (
                      <Button variant="outline" size="sm" onClick={s.handleClearAllFilters}>
                        {t('clearAllFilters')}
                      </Button>
                    )}
                    {s.submittedKeyword && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          s.setDraftKeyword('');
                          s.setSubmittedKeyword('');
                        }}
                      >
                        {t('clearKeyword')}
                      </Button>
                    )}
                  </div>
                </section>
              )}
            </div>
            {!s.awaitingResults && s.data.count > 0 && hasPager && (
              <div className="flex justify-center border-t border-border/70 bg-card px-3 py-2">
                <DataPagination
                  totalItems={s.data.count}
                  page={
                    s.queryState.limit > 0
                      ? Math.floor(s.queryState.offset / s.queryState.limit) + 1
                      : 1
                  }
                  pageSize={s.queryState.limit}
                  onPageChange={s.handlePage}
                  onPageSizeChange={s.handleLimitChange}
                  pageSizeOptions={EXPLORE_PAGE_SIZE_OPTIONS}
                />
              </div>
            )}
          </div>
        </main>
      </div>

      <AnnotationEditDialog
        open={editFlow.dialogOpen}
        onOpenChange={editFlow.setDialogOpen}
        graphs={editFlow.editingGraphs}
        allographs={editFlow.allographs}
        hands={editFlow.hands}
        handDisabled={editFlow.handDisabled}
        handDisabledReason={editFlow.handDisabledReason}
        onGraphSaved={handleGraphSaved}
      />
    </div>
  );
}
