import { fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ResultType } from '@/lib/search-types';
import { renderWithQueryClient } from '@/test/render';
import { jsonResponse } from '@/test/responses';
import { SearchPage } from './search-page';

const hoisted = vi.hoisted(() => ({
  params: new URLSearchParams(),
  manuscripts: 712,
  /** Set, it holds back the answer for all texts. */
  allTexts: undefined as Promise<void> | undefined,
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
vi.mock('@/contexts/site-features-context', async () => {
  const config = (await import('@/lib/site-features')).getDefaultConfig();
  return {
    useSiteFeatures: () => ({
      enabledCategories: ['manuscripts', 'texts'],
      getCategoryConfig: (type: ResultType) => config.searchCategories[type],
      isSectionEnabled: () => false,
    }),
  };
});

const COVERAGE = /Texts transcribed: 297\/712 · Texts translated: 214\/712/;

beforeEach(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const url = input instanceof Request ? input.url : String(input);
      if (!url.includes('/texts/')) {
        return jsonResponse({ results: [], total: hoisted.manuscripts });
      }
      const filtered = url.includes('selected_facets');
      if (!filtered) await hoisted.allTexts;
      return jsonResponse({
        results: [],
        total: filtered ? 12 : 511,
        limit: 20,
        offset: 0,
        facetDistribution: {
          text_type: filtered ? { Transcription: 12 } : { Transcription: 297, Translation: 214 },
        },
      });
    })
  );
});

afterEach(() => {
  hoisted.params = new URLSearchParams();
  hoisted.manuscripts = 712;
  hoisted.allTexts = undefined;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Waits for the results and the manuscript count, so an absent line is not just early. */
const settled = () =>
  waitFor(() => {
    expect(screen.getAllByText('511').length).toBeGreaterThan(0);
    expect(screen.getAllByText('712').length).toBeGreaterThan(0);
  });

describe('how much is transcribed and translated', () => {
  it('shows above all texts', async () => {
    renderWithQueryClient(<SearchPage resultType="texts" />);
    expect(await screen.findByText(COVERAGE)).toBeTruthy();
  });

  it.each(['keyword=rex', 'min_date=1200', 'text_type=Transcription'])(
    'is left out with %s',
    async (query) => {
      hoisted.params = new URLSearchParams(query);
      renderWithQueryClient(<SearchPage resultType="texts" />);
      await settled();
      expect(screen.queryByText(/Texts transcribed/)).toBeNull();
    }
  );

  it("does not pass a cleared filter's figures off as the corpus's", async () => {
    let answer = () => {};
    hoisted.allTexts = new Promise((resolve) => (answer = resolve));
    hoisted.params = new URLSearchParams('selected_facets=text_type:Transcription');
    renderWithQueryClient(<SearchPage resultType="texts" />);
    await waitFor(() => expect(screen.getAllByText('12').length).toBeGreaterThan(0));
    expect(screen.queryByText(/Texts transcribed/)).toBeNull();

    fireEvent.click(screen.getAllByRole('button', { name: /clear all/i })[0]);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.queryByText(/Texts transcribed/)).toBeNull();
    answer();
    expect(await screen.findByText(COVERAGE)).toBeTruthy();
  });

  it('is left out when the manuscript count failed', async () => {
    hoisted.manuscripts = 0;
    renderWithQueryClient(<SearchPage resultType="texts" />);
    await waitFor(() => expect(screen.getAllByText('511').length).toBeGreaterThan(0));
    await waitFor(() => expect(screen.getAllByText('0').length).toBeGreaterThan(0));
    expect(screen.queryByText(/Texts transcribed/)).toBeNull();
  });

  it('is left out on other tabs', async () => {
    renderWithQueryClient(<SearchPage resultType="texts" />);
    await screen.findByText(COVERAGE);
    fireEvent.click(screen.getByRole('tab', { name: /712/ }));
    await waitFor(() => expect(screen.queryByText(/Texts transcribed/)).toBeNull());
  });
});
