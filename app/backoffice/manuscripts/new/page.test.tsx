/** @vitest-environment jsdom */
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { renderWithQueryClient } from '@/test/render';

const createHistoricalItem = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/contexts/auth-context', () => import('@/test/mocks/auth-context'));
vi.mock('sonner', () => import('@/test/mocks/sonner'));
vi.mock('@/hooks/backoffice/use-lookups', () => ({
  useDates: () => ({
    data: [
      { id: 1, date: '1150', min_weight: 1150, max_weight: 1150 },
      { id: 2, date: 's. xii med.', min_weight: 1133, max_weight: 1166 },
    ],
  }),
  useRepositories: () => ({ data: [], isError: false, isFetching: false, refetch: vi.fn() }),
  useItemTypes: () => ({ data: [{ value: 'charter', label: 'Charter' }] }),
}));
vi.mock('@/services/backoffice/manuscripts', () => ({
  createHistoricalItem: (...args: unknown[]) => createHistoricalItem(...args),
  createItemPart: vi.fn(),
  createCurrentItem: vi.fn(),
  deleteHistoricalItem: vi.fn(),
  deleteCurrentItem: vi.fn(),
}));

import NewManuscriptPage from './page';

describe('NewManuscriptPage', () => {
  it('creates the item with its probable dates and no free text probable date', async () => {
    createHistoricalItem.mockResolvedValue({ id: 9 });
    renderWithQueryClient(<NewManuscriptPage />, { modelLabels: true, tooltip: true });

    expect(screen.getByText('Attributed date')).toBeTruthy();
    fireEvent.click(screen.getByRole('combobox', { name: /Probable dates/ }));
    fireEvent.click(await screen.findByRole('option', { name: /^s\. xii med\./ }));
    fireEvent.click(screen.getByRole('button', { name: 'Create & Edit' }));

    await waitFor(() => expect(createHistoricalItem).toHaveBeenCalledTimes(1));
    const payload = createHistoricalItem.mock.calls[0][0];
    expect(payload.probable_dates).toEqual([2]);
    expect(payload).not.toHaveProperty('probable_text_date');
  });

  it('drops a probable date once it becomes the attributed date', async () => {
    createHistoricalItem.mockClear();
    createHistoricalItem.mockResolvedValue({ id: 9 });
    renderWithQueryClient(<NewManuscriptPage />, { modelLabels: true, tooltip: true });

    fireEvent.click(screen.getByRole('combobox', { name: /Probable dates/ }));
    fireEvent.click(await screen.findByRole('option', { name: /^s\. xii med\./ }));
    fireEvent.click(screen.getByRole('combobox', { name: /Attributed date/ }));
    fireEvent.click(await screen.findByRole('option', { name: /^s\. xii med\./ }));

    expect(screen.queryByRole('button', { name: 'Remove s. xii med.' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Create & Edit' }));
    await waitFor(() => expect(createHistoricalItem).toHaveBeenCalledTimes(1));
    const payload = createHistoricalItem.mock.calls[0][0];
    expect(payload.date).toBe(2);
    expect(payload.probable_dates).toEqual([]);
  });

  it('says where to add the first repository when there is none', () => {
    renderWithQueryClient(<NewManuscriptPage />, { modelLabels: true, tooltip: true });

    expect(screen.getByRole('link', { name: 'Add the first one' }).getAttribute('href')).toBe(
      '/backoffice/repositories'
    );
  });
});
