import { fireEvent, screen, waitFor, within } from '@testing-library/react';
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
    enabledCategories: ['manuscripts', 'graphs'],
    getCategoryConfig: (type: ResultType) => hoisted.config!.searchCategories[type],
    isSectionEnabled: () => false,
  }),
}));

const isBoundsRequest = (url: string) => /facets=(hand_)?date_min%2C/.test(url);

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

    fireEvent.click(await screen.findByRole('button', { name: 'fieldItemDate' }));

    expect(await screen.findByText('1093')).toBeTruthy();
    expect(screen.getByText('1309')).toBeTruthy();
    expect(
      screen.getAllByRole('slider').map((thumb) => thumb.getAttribute('aria-valuenow'))
    ).toEqual(['1150', '1200']);
  });

  it("names the date filter tag after the site's item date", async () => {
    renderWithQueryClient(<SearchPage resultType="manuscripts" />);

    expect((await screen.findAllByText('fieldItemDate: 1150 - 1200')).length).toBeGreaterThan(0);
    expect(screen.queryByText('Date: 1150 - 1200')).toBeNull();
  });

  it("names the date filter tag after the site's item date in the mobile filter sheet", async () => {
    renderWithQueryClient(<SearchPage resultType="manuscripts" />);

    fireEvent.click(document.getElementById('search-filters-mobile-trigger') as HTMLElement);

    const sheet = await screen.findByRole('dialog');
    expect(await within(sheet).findByText('fieldItemDate: 1150 - 1200')).toBeTruthy();
  });

  it('sends no date range request while the date filter is hidden', async () => {
    hoisted.config!.searchCategories.manuscripts.visibleFacets = ['format'];

    renderWithQueryClient(<SearchPage resultType="manuscripts" />);

    await waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(vi.mocked(fetch).mock.calls.some(([input]) => isBoundsRequest(String(input)))).toBe(
      false
    );
  });

  it('sends no hand date range request on Graphs while the Hand Date filter is off', async () => {
    renderWithQueryClient(<SearchPage resultType="graphs" />);

    await waitFor(() => expect(fetch).toHaveBeenCalled());
    expect(vi.mocked(fetch).mock.calls.some(([input]) => isBoundsRequest(String(input)))).toBe(
      false
    );
  });

  it('reads the hand date range on Graphs once the Hand Date filter is on', async () => {
    hoisted.config!.searchCategories.graphs.visibleFacets = ['hand_date'];

    renderWithQueryClient(<SearchPage resultType="graphs" />);

    await waitFor(() =>
      expect(
        vi
          .mocked(fetch)
          .mock.calls.some(([input]) => String(input).includes('facets=hand_date_min%2C'))
      ).toBe(true)
    );
  });
});
