'use client';

import * as React from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { useTranslations } from 'next-intl';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useModelLabels } from '@/contexts/model-labels-context';
import { cn } from '@/lib/utils';
import {
  buildSortFields,
  humanizeSortField,
  parseOrdering,
  sortLabelKey,
  type SearchOrdering,
} from '@/lib/search-sort';

/** Sentinel for the "no explicit sort" option — Radix Select forbids an empty value. */
const DEFAULT_VALUE = '__default__';

type SortControlProps = {
  /** The `ordering` block from the facets response; drives the field list. */
  ordering: SearchOrdering;
  /** The user's explicit choice (`queryState.ordering`), null when unset. */
  value: string | null;
  onChange: (next: { attribute: string | null; descending: boolean }) => void;
  resultType?: string;
  className?: string;
};

/**
 * "Sort by" dropdown plus a direction toggle, available in every view mode.
 *
 * Table view can already sort by clicking column headers, but grid, timeline,
 * map and distribution had no sort affordance at all — and grid is exactly where
 * researchers browse graphs (archetype-pal/frontend#67). The field list comes
 * from the response, never a hardcoded per-type list, so the terms stay
 * customisable per site via the backend registry.
 */
export function SortControl({
  ordering,
  value,
  onChange,
  resultType,
  className,
}: SortControlProps) {
  const t = useTranslations('search');
  const { getLabel } = useModelLabels();

  const labelFor = React.useCallback(
    (attribute: string) => {
      // A site can add a sortable attribute without shipping a translation for
      // it; fall back to a humanized name rather than rendering a raw key.
      const key = `sortFields.${sortLabelKey(attribute, resultType)}`;
      const translated = t.has(key) ? t(key, { itemDate: getLabel('fieldItemDate') }) : '';
      return translated || humanizeSortField(attribute);
    },
    [t, resultType, getLabel]
  );

  const fields = React.useMemo(() => buildSortFields(ordering, labelFor), [ordering, labelFor]);
  const { attribute, descending } = parseOrdering(value);

  // No response yet (or an index with nothing sortable) — render nothing rather
  // than an empty dropdown.
  if (fields.length === 0) return null;

  const selected = attribute && fields.some((f) => f.attribute === attribute) ? attribute : null;
  const directionLabel = descending ? t('sortDescending') : t('sortAscending');

  return (
    <div
      className={cn(
        'items-center gap-1.5 rounded-md border border-border/70 bg-muted/35 px-1.5 py-1',
        className
      )}
    >
      <span className="inline-flex shrink-0 items-center gap-1 px-1 text-[11px] font-medium text-muted-foreground">
        <ArrowUpDown className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{t('sortBy')}</span>
      </span>
      <Select
        value={selected ?? DEFAULT_VALUE}
        onValueChange={(next) =>
          onChange({
            attribute: next === DEFAULT_VALUE ? null : next,
            // Changing field keeps the current direction, matching legacy behaviour.
            descending,
          })
        }
      >
        <SelectTrigger
          className="h-8 w-auto max-w-[156px] gap-1.5 border-border/80 bg-background text-xs lg:max-w-64"
          aria-label={t('sortByLabel')}
          title={t('sortByLabel')}
        >
          <SelectValue placeholder={t('sortDefault')} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={DEFAULT_VALUE} className="text-xs">
            {t('sortDefault')}
          </SelectItem>
          {fields.map((field) => (
            <SelectItem key={field.attribute} value={field.attribute} className="text-xs">
              {field.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <button
        type="button"
        disabled={!selected}
        // The direction has to live in the accessible NAME: aria-label wins the
        // name computation outright, so a direction carried only by `title` (or
        // only by the arrow icon) is never announced — a screen-reader user hears
        // the identical string in both states and cannot tell which way it sorts.
        aria-label={`${t('sortReverse')} (${directionLabel})`}
        aria-pressed={descending}
        title={`${t('sortReverse')} (${directionLabel})`}
        onClick={() => selected && onChange({ attribute: selected, descending: !descending })}
        className={cn(
          'inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          selected
            ? 'text-muted-foreground hover:bg-muted hover:text-foreground'
            : 'cursor-not-allowed text-muted-foreground/30'
        )}
      >
        {descending ? <ArrowDown className="h-4 w-4" /> : <ArrowUp className="h-4 w-4" />}
      </button>
    </div>
  );
}
