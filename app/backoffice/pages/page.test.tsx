import { fireEvent, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import PagesPage from './page';
import type { PageListItem, PageStatus } from '@/lib/pages';
import { renderWithQueryClient } from '@/test/render';

const { getPages } = vi.hoisted(() => ({ getPages: vi.fn() }));

vi.mock('@/contexts/auth-context', () => import('@/test/mocks/auth-context'));
vi.mock('next/navigation', () => import('@/test/mocks/next-navigation'));
vi.mock('sonner', () => import('@/test/mocks/sonner'));
vi.mock('@/services/backoffice/pages', () => ({
  getPages,
  getMenuHeadings: vi.fn(async () => [
    { id: 1, slug: 'z-archive', title: { en: 'Archive', fr: '', de: '' } },
    { id: 2, slug: 'a-research', title: { en: 'Research', fr: '', de: '' } },
  ]),
  updatePage: vi.fn(),
  deletePage: vi.fn(),
}));

let nextId = 0;

function page(
  slug: string,
  title: string,
  {
    menu = null,
    status = 'Published',
    quickLink = false,
  }: Partial<{
    menu: string | null;
    status: PageStatus;
    quickLink: boolean;
  }> = {}
): PageListItem {
  nextId += 1;
  return {
    id: nextId,
    slug,
    title: { en: title, fr: '', de: '' },
    status,
    menu_heading: menu,
    order: 0,
    include_in_quick_link: quickLink,
    updated_at: '2026-12-01T00:00:00Z',
  };
}

const shownTitles = () =>
  screen
    .getAllByRole('link')
    .filter((link) => link.getAttribute('href')?.startsWith('/backoffice/pages/'))
    .map((link) => link.textContent);

const sortBy = (column: string) =>
  fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${column}`) }));

describe('<PagesPage> sorting', () => {
  it('sorts by path, menu heading and status from their headings', async () => {
    getPages.mockResolvedValue([
      page('c', 'one'),
      page('a', 'two', { menu: 'a-research', status: 'Draft' }),
      page('b', 'three', { menu: 'z-archive' }),
    ]);
    renderWithQueryClient(<PagesPage />);
    await within(await screen.findByRole('table')).findByText('Research');

    sortBy('Path');
    expect(shownTitles()).toEqual(['two', 'three', 'one']);

    sortBy('Menu');
    expect(shownTitles()).toEqual(['one', 'three', 'two']);

    sortBy('Status');
    expect(shownTitles()).toEqual(['two', 'one', 'three']);
  });

  it('sorts titles as shown, with an untitled page under its slug', async () => {
    getPages.mockResolvedValue([
      page('third', 'c page'),
      page('bb-untitled', ''),
      page('second', 'b page'),
    ]);
    renderWithQueryClient(<PagesPage />);
    await screen.findByText('c page');

    sortBy('Title');

    expect(shownTitles()).toEqual(['b page', 'bb-untitled', 'c page']);
  });

  it('lists the pages in the quick links first, and last on a second click', async () => {
    getPages.mockResolvedValue([
      page('first', 'a page'),
      page('linked', 'b page', { quickLink: true }),
      page('last', 'c page'),
    ]);
    renderWithQueryClient(<PagesPage />);
    await screen.findByText('a page');

    sortBy('Quick Link');
    expect(shownTitles()[0]).toBe('b page');

    sortBy('Quick Link');
    expect(shownTitles().at(-1)).toBe('b page');
  });
});
