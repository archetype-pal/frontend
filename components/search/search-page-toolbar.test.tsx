import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ResultType } from '@/lib/search-types';
import { renderWithQueryClient } from '@/test/render';
import { jsonResponse } from '@/test/responses';
import { SearchPage } from './search-page';

const hoisted = vi.hoisted(() => ({
  isAuthenticated: false,
  params: new URLSearchParams(),
}));

vi.mock('next/navigation', async () => ({
  ...(await import('@/test/mocks/next-navigation')),
  useSearchParams: () => hoisted.params,
}));
vi.mock('@/contexts/model-labels-context', () => import('@/test/mocks/model-labels-context'));
vi.mock('@/contexts/auth-context', () => ({
  useAuth: () => ({ isAuthenticated: hoisted.isAuthenticated, user: null }),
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
      enabledCategories: ['manuscripts', 'graphs'],
      getCategoryConfig: (type: ResultType) => config.searchCategories[type],
      isSectionEnabled: () => false,
    }),
  };
});

beforeEach(() => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => jsonResponse({ results: [], total: 712 }))
  );
});

afterEach(() => {
  hoisted.isAuthenticated = false;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** The header's second row, which holds the result-type tabs. */
const categoryRow = () => {
  const tabs = screen.getAllByRole('tablist').at(-1)!;
  return within(tabs.parentElement!.parentElement!.parentElement!);
};

describe('SearchPage toolbar', () => {
  it('toggles the filters panel from the start of the category row', () => {
    renderWithQueryClient(<SearchPage resultType="manuscripts" />);

    fireEvent.click(categoryRow().getByRole('button', { name: 'Hide filters panel' }));

    expect(categoryRow().getAllByRole('button')[0].getAttribute('aria-label')).toBe(
      'Show filters panel'
    );
  });

  it('ends the category row with the field configuration when signed in', () => {
    hoisted.isAuthenticated = true;
    renderWithQueryClient(<SearchPage resultType="manuscripts" />);

    expect(categoryRow().getAllByRole('button').at(-1)!.getAttribute('aria-label')).toBe(
      'Configure visible fields'
    );
  });

  it('has no field configuration when signed out', () => {
    renderWithQueryClient(<SearchPage resultType="manuscripts" />);

    expect(screen.queryByRole('button', { name: 'Configure visible fields' })).toBeNull();
  });

  it('shows the actions menu as an icon with a name and tooltip', () => {
    renderWithQueryClient(<SearchPage resultType="manuscripts" />);

    const trigger = screen.getByRole('button', { name: 'Search actions' });
    expect(trigger.textContent).toBe('');
    expect(trigger.title).toContain('Search actions');
  });

  it('keeps the word after the count for screen readers only', async () => {
    renderWithQueryClient(<SearchPage resultType="manuscripts" />);

    const count = (await screen.findAllByText('712')).find((el) => !el.closest('[role="tab"]'));
    expect(count?.nextElementSibling?.textContent).toBe('results');
    expect(count?.nextElementSibling?.className).toBe('sr-only');
  });
});
