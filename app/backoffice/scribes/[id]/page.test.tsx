/** @vitest-environment jsdom */
import { act, Suspense } from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import ScribeDetailPage from './page';
import { renderWithQueryClient } from '@/test/render';

const updateScribeMock = vi.fn();
const DATES = [
  { id: 1, date: '1150', min_weight: 1150, max_weight: 1150 },
  { id: 2, date: 's. xii med.', min_weight: 1133, max_weight: 1166 },
  { id: 20, date: '1162 X 1165', min_weight: 1162, max_weight: 1165 },
];

vi.mock('@/contexts/auth-context', () => import('@/test/mocks/auth-context'));
vi.mock('sonner', () => import('@/test/mocks/sonner'));
vi.mock('next/navigation', () => import('@/test/mocks/next-navigation'));
vi.mock('@/lib/backoffice/walk-paginated', () => ({ walkPaginated: async () => [] }));
vi.mock('@/services/backoffice/scribes', () => ({
  getScribe: async (id: number) => ({
    id,
    name: 'Scribe A',
    period: null,
    period_display: null,
    probable_dates: [2],
    dating_notes: '',
    scriptorium: 10,
    scriptorium_display: 'Worcester',
    hand_count: 0,
  }),
  updateScribe: (...args: unknown[]) => updateScribeMock(...args),
  deleteScribe: vi.fn(),
}));
vi.mock('@/services/backoffice/manuscripts', () => ({
  getDates: async () => DATES,
  getPlaces: async () => [
    { id: 10, name: 'Worcester' },
    { id: 11, name: 'Canterbury' },
  ],
  createPlace: vi.fn(),
}));

describe('<ScribeDetailPage>', () => {
  it("picks the scribe's scriptorium from the place list", async () => {
    updateScribeMock.mockResolvedValue({});
    await act(async () => {
      renderWithQueryClient(
        <Suspense fallback={null}>
          <ScribeDetailPage params={Promise.resolve({ id: '4' })} />
        </Suspense>
      );
    });

    const picker = await screen.findByRole('combobox', { name: 'Scriptorium' });
    expect(picker.textContent).toContain('Worcester');
    fireEvent.click(picker);
    fireEvent.click(await screen.findByRole('option', { name: 'Canterbury' }));
    fireEvent.click(screen.getByRole('button', { name: /Save/ }));

    await waitFor(() =>
      expect(updateScribeMock).toHaveBeenCalledWith(4, expect.objectContaining({ scriptorium: 11 }))
    );
  });

  it("picks the scribe's period from the date list", async () => {
    updateScribeMock.mockReset();
    updateScribeMock.mockResolvedValue({});
    await act(async () => {
      renderWithQueryClient(
        <Suspense fallback={null}>
          <ScribeDetailPage params={Promise.resolve({ id: '4' })} />
        </Suspense>
      );
    });

    fireEvent.click(await screen.findByRole('combobox', { name: 'Period' }));
    fireEvent.click(await screen.findByRole('option', { name: /1162 X 1165/ }));
    fireEvent.click(screen.getByRole('button', { name: /Save/ }));

    await waitFor(() =>
      expect(updateScribeMock).toHaveBeenCalledWith(4, expect.objectContaining({ period: 20 }))
    );
  });

  it.each([
    ['links a scribe to their public profile', '5', true],
    ['has no profile link for the placeholder scribe, which has no public page', '-1', false],
  ])('%s', async (_name, id, linked) => {
    await act(async () => {
      renderWithQueryClient(
        <Suspense fallback={null}>
          <ScribeDetailPage params={Promise.resolve({ id })} />
        </Suspense>
      );
    });

    await screen.findByRole('combobox', { name: 'Scriptorium' });
    expect(screen.queryByRole('link', { name: /public profile/i }) !== null).toBe(linked);
  });

  it('saves the probable dates and the dating notes', async () => {
    updateScribeMock.mockResolvedValue({});
    await act(async () => {
      renderWithQueryClient(
        <Suspense fallback={null}>
          <ScribeDetailPage params={Promise.resolve({ id: '4' })} />
        </Suspense>
      );
    });

    fireEvent.click(await screen.findByRole('button', { name: 'Remove s. xii med.' }));
    fireEvent.click(screen.getByRole('combobox', { name: 'Probable dates' }));
    fireEvent.click(await screen.findByRole('option', { name: /^1150/ }));
    fireEvent.change(screen.getByLabelText('Dating notes'), {
      target: { value: 'Charter evidence.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save/ }));

    await waitFor(() =>
      expect(updateScribeMock).toHaveBeenCalledWith(
        4,
        expect.objectContaining({ probable_dates: [1], dating_notes: 'Charter evidence.' })
      )
    );
  });

  it('drops a probable date once it becomes the period', async () => {
    updateScribeMock.mockResolvedValue({});
    await act(async () => {
      renderWithQueryClient(
        <Suspense fallback={null}>
          <ScribeDetailPage params={Promise.resolve({ id: '4' })} />
        </Suspense>
      );
    });

    await screen.findByRole('button', { name: 'Remove s. xii med.' });
    fireEvent.click(screen.getByRole('combobox', { name: 'Period' }));
    fireEvent.click(await screen.findByRole('option', { name: /^s\. xii med\./ }));

    expect(screen.queryByRole('button', { name: 'Remove s. xii med.' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Save/ }));
    await waitFor(() =>
      expect(updateScribeMock).toHaveBeenCalledWith(
        4,
        expect.objectContaining({ period: 2, probable_dates: [] })
      )
    );
  });
});
