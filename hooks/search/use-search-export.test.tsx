import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { downloadBlob } from '@/lib/download';
import type { ModelLabelKey, ModelLabelLocale } from '@/lib/model-labels';
import type { QueryState } from '@/lib/search-query';
import { jsonResponse } from '@/test/responses';
import { useSearchExport } from './use-search-export';

vi.mock('sonner', () => import('@/test/mocks/sonner'));
vi.mock('@/lib/download', () => ({ downloadBlob: vi.fn() }));

const QUERY_STATE: QueryState = {
  limit: 20,
  offset: 0,
  ordering: null,
  selected_facets: [],
  dateParams: {},
  extraParams: {},
};

const frenchSession = (key: ModelLabelKey, locale?: ModelLabelLocale) =>
  key === 'fieldItemDate' ? (locale === 'en' ? 'Document Date' : 'Date du document') : key;

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => jsonResponse([{ shelfmark: 'MS 1', date: '1160' }]))
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('useSearchExport formatted export', () => {
  it.each([
    ['csv', 'Shelfmark,Document Date\nMS 1,1160'],
    ['json', JSON.stringify([{ Shelfmark: 'MS 1', 'Document Date': '1160' }], null, 2)],
  ] as const)(
    "heads the %s item date with the site's English name in a French session",
    async (format, file) => {
      const { result } = renderHook(() =>
        useSearchExport({
          queryState: QUERY_STATE,
          resultType: 'images',
          submittedKeyword: '',
          getLabel: frenchSession,
          visibleColumns: ['Shelfmark', 'Date'],
        })
      );

      await act(() => result.current.handleFormattedExport(format, 'page'));

      const blob = vi.mocked(downloadBlob).mock.calls[0][1];
      expect(await blob.text()).toBe(file);
    }
  );
});
