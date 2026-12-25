/** @vitest-environment jsdom */
import { fireEvent, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getDefaultConfig } from '@/lib/site-features';
import type { ResultType } from '@/lib/search-types';
import { renderWithQueryClient } from '@/test/render';
import { jsonResponse } from '@/test/responses';
import { SearchPage } from './search-page';

const hoisted = vi.hoisted(() => ({ down: true }));

vi.mock('next/navigation', () => import('@/test/mocks/next-navigation'));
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
    getCategoryConfig: (type: ResultType) => getDefaultConfig().searchCategories[type],
    isSectionEnabled: () => false,
  }),
}));

beforeEach(() => {
  hoisted.down = true;
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  vi.stubGlobal(
    'fetch',
    vi.fn(async () =>
      hoisted.down ? new Response('{}', { status: 500 }) : jsonResponse({ results: [], total: 0 })
    )
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('SearchPage while the search service is down', () => {
  it('says so, not that nothing matches, and recovers on a retry', async () => {
    renderWithQueryClient(<SearchPage resultType="manuscripts" />);

    expect(await screen.findByRole('alert', undefined, { timeout: 5000 })).toHaveProperty(
      'textContent',
      expect.stringContaining('The search is not available')
    );
    expect(screen.queryByText('Nothing in the archive matches')).toBeNull();

    hoisted.down = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Nothing in the archive matches')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
