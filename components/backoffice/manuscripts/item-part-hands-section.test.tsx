/** @vitest-environment jsdom */
import * as React from 'react';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { backofficeKeys } from '@/lib/backoffice/query-keys';
import type { AdminHandListItem, AdminScribeListItem } from '@/types/backoffice';

vi.mock('@/contexts/auth-context', () => import('@/test/mocks/auth-context'));

const proxyFetchMock = vi.fn();
vi.mock('@/lib/api-fetch', () => ({
  proxyFetch: (...args: unknown[]) => proxyFetchMock(...args),
}));

const createHandMock = vi.fn();
vi.mock('@/services/backoffice/scribes', () => ({
  createHand: (...args: unknown[]) => createHandMock(...args),
}));

import { ItemPartHandsSection, formatScribeOptionLabel } from './item-part-hands-section';
import { renderWithQueryClient } from '@/test/render';

const HAND = {
  id: 11,
  name: 'Main hand',
  scribe: 21,
  scribe_name: 'Scribe A',
} as AdminHandListItem;

const SCRIBES = [
  { id: 21, name: 'Scribe A' },
  { id: 22, name: 'Scribe B' },
] as AdminScribeListItem[];

let hands: AdminHandListItem[] = [];

const page = (results: unknown[], next: string | null = null) =>
  new Response(JSON.stringify({ next, results }));
const serverError = () => new Response('{}', { status: 500 });

function renderSection() {
  const { client } = renderWithQueryClient(<ItemPartHandsSection itemPartId={5} />);
  const invalidateSpy = vi.spyOn(client, 'invalidateQueries');
  return { invalidateSpy };
}

beforeEach(() => {
  hands = [HAND];
  proxyFetchMock.mockReset();
  proxyFetchMock.mockImplementation(async (path: string) =>
    page(path.includes('/scribes/scribes/') ? SCRIBES : hands)
  );
  createHandMock.mockReset();
  createHandMock.mockResolvedValue({});
});

describe('ItemPartHandsSection', () => {
  it("lists the part's own hands, each linking to its hand page", async () => {
    renderSection();

    const link = await screen.findByRole('link', { name: /Main hand/ });
    expect(link.getAttribute('href')).toBe('/backoffice/hands/11');
    expect(screen.getByText('Hands (1)')).toBeDefined();
    expect(proxyFetchMock.mock.calls[0][0]).toContain('/hands/?item_part=5&');
  });

  it('says graphs cannot be annotated while the part has no hands', async () => {
    hands = [];
    renderSection();

    expect(await screen.findByText(/No hands yet/)).toBeDefined();
    expect(screen.getByText('Hands (0)')).toBeDefined();
  });

  it('adds a hand to this part with the picked scribe and the trimmed name', async () => {
    const { invalidateSpy } = renderSection();
    await screen.findByText('Hands (1)');

    fireEvent.click(screen.getByRole('button', { name: 'Add hand' }));
    const create = screen.getByRole('button', { name: 'Create' }) as HTMLButtonElement;
    expect(create.disabled).toBe(true);

    await waitFor(() =>
      expect((screen.getByRole('combobox') as HTMLButtonElement).disabled).toBe(false)
    );
    fireEvent.click(screen.getByRole('combobox'));
    fireEvent.change(await screen.findByPlaceholderText('Search scribes...'), {
      target: { value: 'Scribe B' },
    });
    fireEvent.click(await screen.findByRole('option', { name: 'Scribe B' }));
    expect(create.disabled).toBe(true);

    fireEvent.change(screen.getByLabelText(/Name/), { target: { value: '  Second hand  ' } });
    expect(create.disabled).toBe(false);
    fireEvent.click(create);

    await waitFor(() => expect(createHandMock).toHaveBeenCalledTimes(1));
    expect(createHandMock.mock.calls[0][0]).toEqual({
      item_part: 5,
      scribe: 22,
      name: 'Second hand',
    });
    await waitFor(() =>
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: backofficeKeys.hands.all() })
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('shows a load error with a retry when a page of hands fails', async () => {
    proxyFetchMock.mockImplementation(async (path: string) =>
      path.includes('offset=100')
        ? serverError()
        : page(
            [HAND],
            'http://api/api/v1/management/scribes/hands/?item_part=5&limit=100&offset=100'
          )
    );
    renderSection();

    expect(await screen.findByText('Failed to load hands.')).toBeDefined();
    expect(screen.queryByText('Main hand')).toBeNull();

    proxyFetchMock.mockImplementation(async () => page([HAND]));
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Hands (1)')).toBeDefined();
  });

  it('shows a load error with a retry when the scribe list fails', async () => {
    proxyFetchMock.mockImplementation(async (path: string) =>
      path.includes('/scribes/scribes/') ? serverError() : page([HAND])
    );
    renderSection();
    await screen.findByText('Hands (1)');
    fireEvent.click(screen.getByRole('button', { name: 'Add hand' }));

    expect(await screen.findByText('Failed to load scribes.')).toBeDefined();
    expect((screen.getByRole('combobox') as HTMLButtonElement).disabled).toBe(true);

    proxyFetchMock.mockImplementation(async (path: string) =>
      page(path.includes('/scribes/scribes/') ? SCRIBES : [HAND])
    );
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() =>
      expect((screen.getByRole('combobox') as HTMLButtonElement).disabled).toBe(false)
    );
    expect(screen.queryByText('Failed to load scribes.')).toBeNull();
  });

  it('says where to add the first scribe when there is none', async () => {
    proxyFetchMock.mockImplementation(async (path: string) =>
      page(path.includes('/scribes/scribes/') ? [] : [HAND])
    );
    renderSection();
    await screen.findByText('Hands (1)');
    fireEvent.click(screen.getByRole('button', { name: 'Add hand' }));

    const link = await screen.findByRole('link', { name: 'Add the first one' });
    expect(link.getAttribute('href')).toBe('/backoffice/scribes');
  });

  it('names the scribe picker after its label', async () => {
    renderSection();
    await screen.findByText('Hands (1)');
    fireEvent.click(screen.getByRole('button', { name: 'Add hand' }));

    expect(screen.getByRole('combobox', { name: /^Scribe\s*\(required\)$/ })).toBeDefined();
  });

  it('stays open until the new hand is saved', async () => {
    let finishCreate!: () => void;
    createHandMock.mockImplementation(
      () => new Promise<void>((resolve) => (finishCreate = resolve))
    );
    renderSection();
    await screen.findByText('Hands (1)');
    fireEvent.click(screen.getByRole('button', { name: 'Add hand' }));
    await waitFor(() =>
      expect((screen.getByRole('combobox') as HTMLButtonElement).disabled).toBe(false)
    );
    fireEvent.click(screen.getByRole('combobox'));
    fireEvent.click(await screen.findByRole('option', { name: 'Scribe A' }));
    fireEvent.change(screen.getByLabelText(/Name/), { target: { value: 'Second hand' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create' }));
    await waitFor(() => expect(createHandMock).toHaveBeenCalledTimes(1));

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.getByRole('dialog')).toBeDefined();

    await act(async () => finishCreate());
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('displays period and scriptorium in the scribe picker options to tell same-name scribes apart', async () => {
    proxyFetchMock.mockImplementation(async (path: string) =>
      page(
        path.includes('/scribes/scribes/')
          ? [
              {
                id: 31,
                name: 'Anonymous',
                period_display: 'Early 12th c.',
                scriptorium_display: 'St Andrews',
              },
              {
                id: 32,
                name: 'Anonymous',
                period_display: 'Late 12th c.',
                scriptorium_display: 'Holyrood',
              },
            ]
          : hands
      )
    );

    renderSection();
    await screen.findByText('Hands (1)');
    fireEvent.click(screen.getByRole('button', { name: 'Add hand' }));

    await waitFor(() =>
      expect((screen.getByRole('combobox') as HTMLButtonElement).disabled).toBe(false)
    );
    fireEvent.click(screen.getByRole('combobox'));

    expect(
      await screen.findByRole('option', { name: 'Anonymous (Early 12th c. · St Andrews)' })
    ).toBeDefined();
    expect(
      await screen.findByRole('option', { name: 'Anonymous (Late 12th c. · Holyrood)' })
    ).toBeDefined();
  });
});

describe('formatScribeOptionLabel', () => {
  it('combines period and scriptorium when both are provided', () => {
    expect(
      formatScribeOptionLabel({
        name: 'Unknown',
        period_display: 'Early 12th c.',
        scriptorium_display: 'St Andrews',
      })
    ).toBe('Unknown (Early 12th c. · St Andrews)');
  });

  it('displays only period when scriptorium is empty or null', () => {
    expect(
      formatScribeOptionLabel({
        name: 'Unknown',
        period_display: 'Early 12th c.',
        scriptorium_display: '',
      })
    ).toBe('Unknown (Early 12th c.)');

    expect(
      formatScribeOptionLabel({
        name: 'Unknown',
        period_display: 'Early 12th c.',
        scriptorium_display: null,
      })
    ).toBe('Unknown (Early 12th c.)');
  });

  it('displays only scriptorium when period_display is missing', () => {
    expect(
      formatScribeOptionLabel({
        name: 'Unknown',
        period_display: null,
        scriptorium_display: 'Kelso',
      })
    ).toBe('Unknown (Kelso)');
  });

  it('returns plain name when both period_display and scriptorium are missing', () => {
    expect(
      formatScribeOptionLabel({
        name: 'Unknown',
        period_display: null,
        scriptorium_display: '',
      })
    ).toBe('Unknown');
  });

  it('trims whitespace-only scriptorium cleanly', () => {
    expect(
      formatScribeOptionLabel({
        name: 'Unknown',
        period_display: 'Early 12th c.',
        scriptorium_display: '   ',
      })
    ).toBe('Unknown (Early 12th c.)');
  });
});
