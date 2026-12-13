import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getDefaultConfig, type SiteFeaturesConfig } from '@/lib/site-features';
import type { ResultType } from '@/lib/search-types';
import { renderWithQueryClient } from '@/test/render';
import { jsonResponse } from '@/test/responses';
import { SearchPage } from './search-page';

const hoisted = vi.hoisted(() => ({
  params: new URLSearchParams('min_date=1150&max_date=1200'),
  config: null as SiteFeaturesConfig | null,
}));

vi.mock('next/navigation', async () => ({
  ...(await import('@/test/mocks/next-navigation')),
  useSearchParams: () => hoisted.params,
}));
vi.mock('@/contexts/model-labels-context', () => import('@/test/mocks/model-labels-context'));
vi.mock('@/contexts/auth-context', () => ({
  useAuth: () => ({ isAuthenticated: false, user: null }),
}));
vi.mock('@/contexts/search-context', () => ({
  useSearchContext: () => ({
    suggestionsPool: [],
    getServerSuggestions: vi.fn().mockResolvedValue([]),
    setSuggestionsPool: vi.fn(),
    resetSuggestionsPool: vi.fn(),
    loadGlobalSuggestions: vi.fn(),
  }),
}));
vi.mock('@/contexts/site-features-context', () => ({
  useSiteFeatures: () => ({
    enabledCategories: ['manuscripts'],
    getCategoryConfig: (type: ResultType) => hoisted.config!.searchCategories[type],
    isSectionEnabled: () => false,
  }),
}));

const isBoundsRequest = (url: string) => url.includes('facets=date_min%2Cdate_max');

beforeEach(() => {
  hoisted.config = getDefaultConfig();
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) =>
      isBoundsRequest(String(input))
        ? jsonResponse({
            facetStats: { date_min: { min: 1093, max: 1308 }, date_max: { min: 1094, max: 1309 } },
          })
        : jsonResponse({
            facetStats: { date_min: { min: 1150, max: 1190 }, date_max: { min: 1160, max: 1200 } },
            results: [],
            total: 0,
          })
    )
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('SearchPage date filter', () => {
  it('shows the full date range of the tab with the handles on the date window in the URL', async () => {
    renderWithQueryClient(<SearchPage resultType="manuscripts" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Expand panel' }));

    expect(await screen.findByText('1093')).toBeTruthy();
    expect(screen.getByText('1309')).toBeTruthy();
    expect(
      screen.getAllByRole('slider').map((thumb) => thumb.getAttribute('aria-valuenow'))
    ).toEqual(['1150', '1200']);
  });

  it('sends no date range request while the date filter is hidden', async () => {
    hoisted.config!.searchCategories.manuscripts.visibleFacets = ['format'];

    renderWithQueryClient(<SearchPage resultType="manuscripts" />);

    await waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(vi.mocked(fetch).mock.calls.some(([input]) => isBoundsRequest(String(input)))).toBe(
      false
    );
  });
});
