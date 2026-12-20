'use client';

import * as React from 'react';
import { toast } from 'sonner';
import type { ResultType } from '@/lib/search-types';
import { SEARCH_RESULT_CONFIG } from '@/lib/search-types';
import { resolveResultTypeLabel } from '@/lib/search-label-helpers';
import { buildQueryString, type QueryState } from '@/lib/search-query';
import { API_BASE_URL } from '@/lib/api-fetch';
import { buildFormattedCsv, buildFormattedJson } from '@/lib/search-export';
import { downloadBlob } from '@/lib/download';
import type { ModelLabelKey, ModelLabelLocale } from '@/lib/model-labels';

export function useSearchExport(opts: {
  queryState: QueryState;
  resultType: ResultType;
  submittedKeyword: string;
  getLabel: (key: ModelLabelKey, locale?: ModelLabelLocale) => string;
  visibleColumns?: string[];
}) {
  const { queryState, resultType, submittedKeyword, getLabel, visibleColumns } = opts;

  const [exportBusy, setExportBusy] = React.useState(false);
  const [shareFeedback, setShareFeedback] = React.useState<'idle' | 'copied' | 'error'>('idle');

  // Auto-reset share feedback
  React.useEffect(() => {
    if (shareFeedback === 'idle') return;
    const timer = window.setTimeout(() => setShareFeedback('idle'), 1800);
    return () => window.clearTimeout(timer);
  }, [shareFeedback]);

  const handleExport = React.useCallback(
    async (format: 'csv' | 'json' | 'bibtex', scope: 'page' | 'all') => {
      setExportBusy(true);
      try {
        const params = new URLSearchParams(buildQueryString(queryState));
        if (submittedKeyword) params.set('q', submittedKeyword);
        params.set('export_format', format);
        params.set('scope', scope);
        // `download=1` makes the API serve the file itself (CSV, BibTeX or JSON)
        // instead of wrapping the text in JSON.
        params.set('download', '1');
        const endpoint = `${API_BASE_URL}/api/v1/search/${SEARCH_RESULT_CONFIG[resultType].apiPath}/export/?${params.toString()}`;
        const res = await fetch(endpoint, { cache: 'no-store' });
        if (!res.ok) throw new Error(`Export failed: ${res.status}`);
        downloadBlob(
          `${resultType}-${scope}.${format === 'bibtex' ? 'bib' : format}`,
          await res.blob()
        );
        toast.success(
          `Exported ${resolveResultTypeLabel(resultType, getLabel)} as ${format.toUpperCase()}`
        );
      } catch {
        toast.error('Export failed. Try reducing results or choosing another format.');
      } finally {
        setExportBusy(false);
      }
    },
    [queryState, resultType, submittedKeyword, getLabel]
  );

  const handleFormattedExport = React.useCallback(
    async (format: 'csv' | 'json', scope: 'page' | 'all') => {
      if (!visibleColumns?.length) return;
      setExportBusy(true);
      try {
        const params = new URLSearchParams(buildQueryString(queryState));
        if (submittedKeyword) params.set('q', submittedKeyword);
        params.set('export_format', 'json');
        params.set('scope', scope);
        // The rows as the API's JSON file; the columns are formatted here.
        params.set('download', '1');
        const endpoint = `${API_BASE_URL}/api/v1/search/${SEARCH_RESULT_CONFIG[resultType].apiPath}/export/?${params.toString()}`;
        const res = await fetch(endpoint, { cache: 'no-store' });
        if (!res.ok) throw new Error(`Export failed: ${res.status}`);
        const rows = (await res.json()) as Record<string, unknown>[];
        const itemDateName = getLabel('fieldItemDate', 'en');
        const content =
          format === 'csv'
            ? buildFormattedCsv(resultType, rows, visibleColumns, itemDateName)
            : buildFormattedJson(resultType, rows, visibleColumns, itemDateName);
        const blob = new Blob([content], {
          type: format === 'json' ? 'application/json' : 'text/csv;charset=utf-8',
        });
        downloadBlob(`${resultType}-${scope}-formatted.${format}`, blob);
        toast.success(
          `Exported ${resolveResultTypeLabel(resultType, getLabel)} as formatted ${format.toUpperCase()}`
        );
      } catch {
        toast.error('Export failed. Try reducing results or choosing another format.');
      } finally {
        setExportBusy(false);
      }
    },
    [queryState, resultType, submittedKeyword, getLabel, visibleColumns]
  );

  const handleShareSearch = React.useCallback(async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setShareFeedback('copied');
    } catch {
      setShareFeedback('error');
    }
  }, []);

  return {
    exportBusy,
    shareFeedback,
    handleExport,
    handleFormattedExport,
    handleShareSearch,
  };
}
