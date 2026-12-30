/** @vitest-environment jsdom */
import { screen, fireEvent, waitFor, act } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { backofficeKeys } from '@/lib/backoffice/query-keys';
import { renderWithQueryClient } from '@/test/render';
import type { ItemPartNested } from '@/types/backoffice';

const getHistoricalItem = vi.fn();
const updateHistoricalItem = vi.fn();
const datesLookup = vi.fn();
const DATES = [
  { id: 1, date: '1150', min_weight: 1150, max_weight: 1150 },
  { id: 2, date: 's. xii med.', min_weight: 1133, max_weight: 1166 },
  { id: 3, date: 's. xii ex.', min_weight: 1170, max_weight: 1200 },
  { id: 20, date: '1162 X 1165', min_weight: 1162, max_weight: 1165 },
];
const urlParams = { current: new URLSearchParams() };
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => urlParams.current,
}));
vi.mock('@/contexts/auth-context', () => import('@/test/mocks/auth-context'));
vi.mock('sonner', () => import('@/test/mocks/sonner'));
vi.mock('@/hooks/backoffice/use-lookups', () => ({
  useDates: () => datesLookup(),
  useFormats: () => ({ data: [] }),
  useItemTypes: () => ({
    data: [
      { value: 'Agreement', label: 'Agreement' },
      { value: 'Charter', label: 'Charter' },
      { value: 'roll', label: 'Roll' },
    ],
  }),
}));
vi.mock('@/services/backoffice/manuscripts', () => ({
  getHistoricalItem: (...args: unknown[]) => getHistoricalItem(...args),
  updateHistoricalItem: (...args: unknown[]) => updateHistoricalItem(...args),
  deleteHistoricalItem: vi.fn(),
}));
vi.mock('./catalogue-numbers-section', () => ({ CatalogueNumbersSection: () => null }));
vi.mock('./descriptions-section', () => ({ DescriptionsSection: () => null }));
vi.mock('./msdesc-section', () => ({ MsDescSection: () => null }));
vi.mock('./current-location-section', () => ({ CurrentLocationSection: () => null }));
vi.mock('./item-parts-tab', () => ({
  ItemPartsTab: ({ openPartId }: { openPartId?: number }) => <p>Open part: {openPartId}</p>,
}));

import { ManuscriptWorkspace } from './manuscript-workspace';

const ITEM = {
  id: 3,
  type: 'Charter',
  format: null,
  language: 'Latin',
  hair_type: '',
  date: null,
  probable_dates: [],
  probable_text_date: '',
  dating_notes: '',
  catalogue_numbers: [],
  descriptions: [],
  item_parts: [],
  origins: [],
};

function part(id: number, currentItem: number | null): ItemPartNested {
  return {
    id,
    custom_label: '',
    current_item: currentItem,
    current_item_display: null,
    current_item_locus: '',
    display_label: `Part ${id}`,
    repository: null,
    repository_name: null,
    shelfmark: null,
    images: [],
    msdesc_areas: [],
  };
}

beforeEach(() => {
  urlParams.current = new URLSearchParams();
  datesLookup.mockReset();
  datesLookup.mockReturnValue({ data: DATES, isError: false });
  getHistoricalItem.mockReset();
  getHistoricalItem.mockResolvedValue(ITEM);
  updateHistoricalItem.mockReset();
  updateHistoricalItem.mockResolvedValue(ITEM);
});

describe('<ManuscriptWorkspace>', () => {
  it('keeps unsaved edits when the manuscript refetches, e.g. after editing its item', async () => {
    const { client } = renderWithQueryClient(<ManuscriptWorkspace itemId={3} />, {
      modelLabels: true,
      tooltip: true,
    });
    const language = (await screen.findByDisplayValue('Latin')) as HTMLInputElement;
    fireEvent.change(language, { target: { value: 'Scots' } });

    getHistoricalItem.mockResolvedValue({ ...ITEM, probable_text_date: 'c. 1200' });
    await act(() => client.invalidateQueries({ queryKey: backofficeKeys.manuscripts.detail(3) }));
    await waitFor(() => expect(getHistoricalItem).toHaveBeenCalledTimes(2));

    expect(language.value).toBe('Scots');
  });

  it('shows the stored type and saves it back unchanged', async () => {
    renderWithQueryClient(<ManuscriptWorkspace itemId={3} />, { modelLabels: true, tooltip: true });
    const language = await screen.findByDisplayValue('Latin');
    expect(screen.getAllByRole('combobox')[0].textContent).toBe('Charter');

    fireEvent.change(language, { target: { value: 'Scots' } });
    fireEvent.click(screen.getAllByRole('button', { name: /save/i })[0]);

    await waitFor(() =>
      expect(updateHistoricalItem).toHaveBeenCalledWith(
        3,
        expect.objectContaining({ type: 'Charter', language: 'Scots' })
      )
    );
  });

  it('heads the page with the label of the type, not its stored value', async () => {
    getHistoricalItem.mockResolvedValue({ ...ITEM, type: 'roll' });
    renderWithQueryClient(<ManuscriptWorkspace itemId={3} />, { modelLabels: true, tooltip: true });
    await screen.findByDisplayValue('Latin');

    expect(screen.getAllByText('Roll').length).toBeGreaterThan(0);
    expect(screen.queryByText('roll')).toBeNull();
  });

  it('opens on the Details tab', async () => {
    renderWithQueryClient(<ManuscriptWorkspace itemId={3} />, { modelLabels: true, tooltip: true });

    expect(await screen.findByDisplayValue('Latin')).toBeDefined();
    expect(screen.queryByText(/Open part/)).toBeNull();
  });

  it('opens on the part named in the URL', async () => {
    urlParams.current = new URLSearchParams('tab=parts&part=8');
    renderWithQueryClient(<ManuscriptWorkspace itemId={3} />, { modelLabels: true, tooltip: true });

    expect(await screen.findByText('Open part: 8')).toBeDefined();
    expect(screen.queryByDisplayValue('Latin')).toBeNull();
  });

  it('does not return to the part named in the URL after a tab change', async () => {
    urlParams.current = new URLSearchParams('tab=parts&part=8');
    renderWithQueryClient(<ManuscriptWorkspace itemId={3} />, { modelLabels: true, tooltip: true });
    await screen.findByText('Open part: 8');

    const [details, parts] = screen.getAllByRole('tab');
    fireEvent.mouseDown(details);
    expect(screen.queryByText(/Open part/)).toBeNull();
    fireEvent.mouseDown(parts);
    expect(screen.getByText(/Open part/).textContent).toBe('Open part: ');
  });

  it('picks the date from the shared list', async () => {
    renderWithQueryClient(<ManuscriptWorkspace itemId={3} />, { modelLabels: true, tooltip: true });

    fireEvent.click(await screen.findByRole('combobox', { name: /^Attributed date/ }));
    fireEvent.click(await screen.findByRole('option', { name: /1162 X 1165/ }));
    fireEvent.click(screen.getAllByRole('button', { name: /save/i })[0]);

    await waitFor(() =>
      expect(updateHistoricalItem).toHaveBeenCalledWith(3, expect.objectContaining({ date: 20 }))
    );
  });

  it.each([
    ['links the title to the public page of the only part', [part(7, 9)], '/manuscripts/7'],
    ['shows no title link when the item has several parts', [part(7, 9), part(8, 9)], null],
    ['shows no title link when the only part has no item', [part(7, null)], null],
  ])('%s', async (_, item_parts, href) => {
    getHistoricalItem.mockResolvedValue({ ...ITEM, item_parts });
    renderWithQueryClient(<ManuscriptWorkspace itemId={3} />, { modelLabels: true, tooltip: true });

    await screen.findByRole('heading', { name: 'Part 7' });
    const link = screen.queryByRole('link', { name: 'View public page' });
    expect(link?.getAttribute('href') ?? null).toBe(href);
  });
});

describe('<ManuscriptWorkspace> dating', () => {
  const OLD_FIELD = /Probable date \(old free text\)/;

  it('labels the main date as attributed and names each probable date', async () => {
    getHistoricalItem.mockResolvedValue({ ...ITEM, date: 1, probable_dates: [2, 3] });
    renderWithQueryClient(<ManuscriptWorkspace itemId={3} />, { modelLabels: true, tooltip: true });

    expect(await screen.findByText('Attributed date')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Remove s. xii med.' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Remove s. xii ex.' })).toBeTruthy();
  });

  it('saves the probable dates with the item', async () => {
    getHistoricalItem.mockResolvedValue({ ...ITEM, probable_dates: [2, 3] });
    renderWithQueryClient(<ManuscriptWorkspace itemId={3} />, { modelLabels: true, tooltip: true });

    fireEvent.click(await screen.findByRole('button', { name: 'Remove s. xii med.' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(updateHistoricalItem).toHaveBeenCalledWith(
        3,
        expect.objectContaining({ probable_dates: [3] })
      )
    );
  });

  it('drops a probable date once it becomes the attributed date', async () => {
    getHistoricalItem.mockResolvedValue({ ...ITEM, date: 1, probable_dates: [2, 3] });
    renderWithQueryClient(<ManuscriptWorkspace itemId={3} />, { modelLabels: true, tooltip: true });

    await screen.findByRole('button', { name: 'Remove s. xii med.' });
    fireEvent.click(screen.getByRole('combobox', { name: /Attributed date/ }));
    fireEvent.click(await screen.findByRole('option', { name: /^s\. xii med\./ }));

    expect(screen.queryByRole('button', { name: 'Remove s. xii med.' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() =>
      expect(updateHistoricalItem).toHaveBeenCalledWith(
        3,
        expect.objectContaining({ date: 2, probable_dates: [3] })
      )
    );
  });

  it('offers the old free text while no listed date holds it', async () => {
    getHistoricalItem.mockResolvedValue({
      ...ITEM,
      probable_dates: [2],
      probable_text_date: 'Probably early 13th century',
    });
    renderWithQueryClient(<ManuscriptWorkspace itemId={3} />, { modelLabels: true, tooltip: true });

    const field = (await screen.findByRole('textbox', { name: OLD_FIELD })) as HTMLInputElement;
    expect(field.value).toBe('Probably early 13th century');
  });

  it.each([
    ['once a listed date holds it', '  S. XII  med. ', [2]],
    ['when it is empty', '', []],
  ])('hides the old free text %s', async (_, probable_text_date, probable_dates) => {
    getHistoricalItem.mockResolvedValue({ ...ITEM, probable_text_date, probable_dates });
    renderWithQueryClient(<ManuscriptWorkspace itemId={3} />, { modelLabels: true, tooltip: true });

    await screen.findByText('Attributed date');
    expect(screen.queryByRole('textbox', { name: OLD_FIELD })).toBeNull();
  });

  it('hides the old free text while the dates are loading', async () => {
    datesLookup.mockReturnValue({ data: undefined, isError: false });
    getHistoricalItem.mockResolvedValue({
      ...ITEM,
      probable_text_date: 's. xii med.',
      probable_dates: [2],
    });
    renderWithQueryClient(<ManuscriptWorkspace itemId={3} />, { modelLabels: true, tooltip: true });

    await screen.findByText('Attributed date');
    expect(screen.queryByRole('textbox', { name: OLD_FIELD })).toBeNull();
  });

  it('offers the old free text when the dates fail to load', async () => {
    datesLookup.mockReturnValue({ data: undefined, isError: true });
    getHistoricalItem.mockResolvedValue({
      ...ITEM,
      probable_text_date: 's. xii med.',
      probable_dates: [2],
    });
    renderWithQueryClient(<ManuscriptWorkspace itemId={3} />, { modelLabels: true, tooltip: true });

    const field = (await screen.findByRole('textbox', { name: OLD_FIELD })) as HTMLInputElement;
    expect(field.value).toBe('s. xii med.');
  });
});
