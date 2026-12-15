/** @vitest-environment jsdom */
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueryClient } from '@/test/render';

const { getHand, updateHand } = vi.hoisted(() => ({ getHand: vi.fn(), updateHand: vi.fn() }));
const { SCRIPTS, useScripts } = vi.hoisted(() => ({
  SCRIPTS: [
    { id: 1, name: 'Caroline minuscule' },
    { id: 2, name: 'Square minuscule' },
  ],
  useScripts: vi.fn(),
}));
const { DATES } = vi.hoisted(() => ({
  DATES: [
    { id: 1, date: '1150', min_weight: 1150, max_weight: 1150 },
    { id: 2, date: 's. xii med.', min_weight: 1133, max_weight: 1166 },
    { id: 20, date: '1162 X 1165', min_weight: 1162, max_weight: 1165 },
    { id: 3, date: 's. xii ex.', min_weight: 1170, max_weight: 1200 },
  ],
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));
vi.mock('@/contexts/auth-context', () => import('@/test/mocks/auth-context'));
vi.mock('@/services/backoffice/scribes', () => ({ getHand, updateHand, deleteHand: vi.fn() }));
vi.mock('@/hooks/backoffice/use-lookups', () => ({
  useDates: () => ({ data: DATES }),
  useScripts,
}));
vi.mock('@/lib/backoffice/walk-paginated', () => ({ walkPaginated: async () => [] }));
vi.mock('@/components/backoffice/common/place-combobox', () => ({ PlaceCombobox: () => null }));
vi.mock('@/components/backoffice/scribes/hand-descriptions-section', () => ({
  HandDescriptionsSection: () => null,
}));

import HandDetailPage from './page';

const HAND = {
  id: 3,
  name: 'Main hand',
  scribe: 1,
  scribe_name: 'Scribe',
  item_part: 7,
  item_part_display: 'Part',
  script: null,
  script_name: null,
  display_order: 2,
  date: null,
  date_display: null,
  probable_dates: [],
  dating_notes: '',
  internal_note: '',
  place: null,
  place_display: null,
  descriptions: [],
  item_part_images: [],
};

// A promise React already knows is fulfilled, so `use(params)` reads it without suspending.
const resolvedParams = () =>
  Object.assign(Promise.resolve({ id: '3' }), { status: 'fulfilled', value: { id: '3' } });

const renderPage = () => renderWithQueryClient(<HandDetailPage params={resolvedParams()} />);

describe('<HandDetailPage>', () => {
  beforeEach(() => {
    useScripts.mockReset().mockReturnValue({ data: SCRIPTS });
    getHand.mockReset().mockResolvedValue(HAND);
    updateHand.mockReset().mockImplementation(async (_id: number, form: object) => ({
      ...HAND,
      ...form,
    }));
  });

  it("keeps showing the hand's script when the scripts fail to load", async () => {
    useScripts.mockReturnValue({ isError: true, isFetching: false, refetch: vi.fn() });
    getHand.mockResolvedValue({ ...HAND, script: 1, script_name: 'Caroline minuscule' });
    renderPage();

    const field = await screen.findByRole('combobox', { name: 'Script' });
    expect(field.textContent).toBe('Caroline minuscule');
    expect(screen.getByText('Could not load the scripts.')).toBeDefined();
  });

  it('links the item part through its resolver, not as a manuscript id', async () => {
    renderPage();

    const link = await screen.findByRole('link', { name: 'Part' });
    expect(link.getAttribute('href')).toBe('/backoffice/item-parts/7');
  });

  it("shows the hand's display order and saves a new one", async () => {
    renderPage();

    const field = (await screen.findByLabelText('Display order')) as HTMLInputElement;
    expect(field.value).toBe('2');

    fireEvent.change(field, { target: { value: '1' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(updateHand).toHaveBeenCalledWith(3, expect.objectContaining({ display_order: 1 }))
    );
  });

  it('picks the date from the shared list', async () => {
    renderPage();

    fireEvent.click(await screen.findByRole('combobox', { name: 'Date' }));
    fireEvent.click(await screen.findByRole('option', { name: /1162 X 1165/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(updateHand).toHaveBeenCalledWith(3, expect.objectContaining({ date: 20 }))
    );
  });

  it('keeps the display order a whole number of zero or more', async () => {
    renderPage();

    const field = (await screen.findByLabelText('Display order')) as HTMLInputElement;
    fireEvent.change(field, { target: { value: '-4' } });
    expect(field.value).toBe('0');
    fireEvent.change(field, { target: { value: '3.7' } });
    expect(field.value).toBe('3');
  });

  it("shows the hand's script and saves a new one", async () => {
    getHand.mockResolvedValue({ ...HAND, script: 1, script_name: 'Caroline minuscule' });
    renderPage();

    const field = await screen.findByRole('combobox', { name: 'Script' });
    expect(field.textContent).toBe('Caroline minuscule');

    fireEvent.keyDown(field, { key: 'Enter' });
    fireEvent.click(await screen.findByRole('option', { name: 'Square minuscule' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(updateHand).toHaveBeenCalledWith(3, expect.objectContaining({ script: 2 }))
    );
  });

  it('saves the probable dates and the dating notes', async () => {
    getHand.mockResolvedValue({ ...HAND, probable_dates: [2, 3] });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: 'Remove s. xii med.' }));
    fireEvent.click(screen.getByRole('combobox', { name: 'Probable dates' }));
    fireEvent.click(await screen.findByRole('option', { name: /^1150/ }));
    fireEvent.change(screen.getByLabelText('Dating notes'), { target: { value: 'Witness list.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(updateHand).toHaveBeenCalledWith(
        3,
        expect.objectContaining({ probable_dates: [3, 1], dating_notes: 'Witness list.' })
      )
    );
  });

  it('drops a probable date once it becomes the hand date', async () => {
    getHand.mockResolvedValue({ ...HAND, probable_dates: [2] });
    renderPage();

    await screen.findByRole('button', { name: 'Remove s. xii med.' });
    fireEvent.click(screen.getByRole('combobox', { name: 'Date' }));
    fireEvent.click(await screen.findByRole('option', { name: /^s\. xii med\./ }));

    expect(screen.queryByRole('button', { name: 'Remove s. xii med.' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() =>
      expect(updateHand).toHaveBeenCalledWith(
        3,
        expect.objectContaining({ date: 2, probable_dates: [] })
      )
    );
  });

  it('shows the internal note with its staff only hint and saves it', async () => {
    getHand.mockResolvedValue({
      ...HAND,
      internal_note: '[Display note] Kept from the old catalogue.',
    });
    renderPage();

    const field = (await screen.findByLabelText(
      'Internal note (staff only)'
    )) as HTMLTextAreaElement;
    expect(field.value).toBe('[Display note] Kept from the old catalogue.');
    const hint = document.getElementById(field.getAttribute('aria-describedby') ?? '');
    expect(hint?.textContent).toBe('Never shown on the public site or in search results.');

    fireEvent.change(field, { target: { value: 'Checked against the charter.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(updateHand).toHaveBeenCalledWith(
        3,
        expect.objectContaining({ internal_note: 'Checked against the charter.' })
      )
    );
  });

  it('clears the script with None', async () => {
    getHand.mockResolvedValue({ ...HAND, script: 1, script_name: 'Caroline minuscule' });
    renderPage();

    fireEvent.keyDown(await screen.findByRole('combobox', { name: 'Script' }), { key: 'Enter' });
    fireEvent.click(await screen.findByRole('option', { name: 'None' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(updateHand).toHaveBeenCalledWith(3, expect.objectContaining({ script: null }))
    );
  });
});
