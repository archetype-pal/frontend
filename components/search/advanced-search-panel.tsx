'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { ResultType } from '@/lib/search-types';
import { SEARCHABLE_FIELDS_BY_TYPE } from '@/lib/query-builder-fields';
import { useSearchFieldLabel } from '@/hooks/search/use-search-field-label';
import { QueryBuilderPanel } from '@/components/search/query-builder-panel';
import { SearchKeywordBar } from '@/components/search/search-keyword-bar';
import { createEmptyQueryGroup, type QueryGroup } from '@/lib/search-query';

export type AdvancedSearchState = {
  enabled: boolean;
  searchField: string;
  matchingStrategy: 'all' | 'last';
  queryRoot: QueryGroup;
};

type AdvancedSearchPanelProps = {
  resultType: ResultType;
  value: AdvancedSearchState;
  onChange: (next: AdvancedSearchState) => void;
  facetDistribution?: Record<string, Record<string, number>>;
  /** The page-level free-text keyword, hosted here while advanced search is on. */
  keyword: string;
  onKeywordChange: (value: string) => void;
  onKeywordSubmit: (value: string) => void;
  exactPhrase: boolean;
  onExactPhraseChange: (value: boolean) => void;
};

export const DEFAULT_ADVANCED_SEARCH_STATE: AdvancedSearchState = {
  enabled: false,
  searchField: '',
  matchingStrategy: 'all',
  queryRoot: createEmptyQueryGroup('AND'),
};

export function AdvancedSearchPanel({
  resultType,
  value,
  onChange,
  facetDistribution,
  keyword,
  onKeywordChange,
  onKeywordSubmit,
  exactPhrase,
  onExactPhraseChange,
}: AdvancedSearchPanelProps) {
  const t = useTranslations('search');
  const labelFor = useSearchFieldLabel(resultType);
  const update = (patch: Partial<AdvancedSearchState>) => onChange({ ...value, ...patch });

  if (!value.enabled) {
    return null;
  }

  return (
    <section className="rounded-xl border bg-card p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm font-semibold">{t('advancedSearch')}</h3>
            <span className="rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
              {t('advancedSearchPanel.onBadge')}
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            {t('advancedSearchPanel.description')}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() =>
              onChange({
                ...DEFAULT_ADVANCED_SEARCH_STATE,
                enabled: true,
                matchingStrategy: value.matchingStrategy,
              })
            }
          >
            {t('advancedSearchPanel.reset')}
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => update({ enabled: false })}
            aria-pressed={value.enabled}
          >
            {t('advancedSearchPanel.turnOff')}
          </Button>
        </div>
      </div>

      <div className="space-y-1.5">
        <Label className="text-xs">{t('advancedSearchPanel.freeTextSearch')}</Label>
        <SearchKeywordBar
          searchType={resultType}
          value={keyword}
          onChange={onKeywordChange}
          onSubmit={onKeywordSubmit}
          exactPhrase={exactPhrase}
          onExactPhraseChange={onExactPhraseChange}
          inputClassName="h-9 bg-background"
        />
        <p className="text-[11px] text-muted-foreground">
          {t('advancedSearchPanel.freeTextSearchHint')}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label className="text-xs">{t('advancedSearchPanel.keywordSearchFields')}</Label>
          <Select
            value={value.searchField || '__all'}
            onValueChange={(v) => update({ searchField: v === '__all' ? '' : v })}
          >
            <SelectTrigger className="h-8">
              <SelectValue placeholder={t('advancedSearchPanel.allSearchableFields')} />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__all">{t('advancedSearchPanel.allSearchableFields')}</SelectItem>
              {SEARCHABLE_FIELDS_BY_TYPE[resultType]?.map((field) => (
                <SelectItem key={field} value={field}>
                  {labelFor(field)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-[11px] text-muted-foreground">
            {t('advancedSearchPanel.keywordSearchFieldsHint')}
          </p>
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">{t('advancedSearchPanel.matchingStrategy')}</Label>
          <Select
            value={value.matchingStrategy}
            onValueChange={(v) => update({ matchingStrategy: v as 'all' | 'last' })}
          >
            <SelectTrigger className="h-8">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t('advancedSearchPanel.matchAllWords')}</SelectItem>
              <SelectItem value="last">{t('advancedSearchPanel.matchLenient')}</SelectItem>
            </SelectContent>
          </Select>
          <p className="text-[11px] text-muted-foreground">
            {t('advancedSearchPanel.matchingStrategyHint')}
          </p>
        </div>
      </div>

      <div className="border-t pt-3">
        <h4 className="text-xs font-semibold text-muted-foreground mb-2 uppercase tracking-wide">
          {t('advancedSearchPanel.queryBuilderHeading')}
        </h4>
        <QueryBuilderPanel
          resultType={resultType}
          queryRoot={value.queryRoot}
          onQueryRootChange={(queryRoot) => update({ queryRoot })}
          facetDistribution={facetDistribution}
        />
      </div>
    </section>
  );
}
