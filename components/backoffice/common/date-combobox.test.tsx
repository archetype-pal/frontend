/** @vitest-environment jsdom */
import { useState } from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const getDatesMock = vi.fn();
const createDateMock = vi.fn();
vi.mock('@/services/backoffice/manuscripts', () => ({
  getDates: () => getDatesMock(),
  createDate: (payload: unknown) => createDateMock(payload),
}));
vi.mock('@/contexts/auth-context', () => import('@/test/mocks/auth-context'));
vi.mock('sonner', () => import('@/test/mocks/sonner'));

import { DateCombobox } from './date-combobox';
import { renderWithQueryClient } from '@/test/render';

const DATES = [
  { id: 1, date: '1161 X 20 September 1164', min_weight: 1161, max_weight: 1164 },
  { id: 2, date: '1162 X 9 December 1165', min_weight: 1162, max_weight: 1165 },
  { id: 3, date: '1240', min_weight: 1240, max_weight: 1240 },
  { id: 4, date: 's. xii med.', min_weight: 1133, max_weight: 1166 },
];

function Field({ initial, onChange }: { initial: number | null; onChange: (id: unknown) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <label htmlFor="date">Date of hand</label>
      <DateCombobox
        id="date"
        value={value}
        onChange={(id) => {
          setValue(id);
          onChange(id);
        }}
      />
    </>
  );
}

function renderField(initial: number | null = null) {
  const onChange = vi.fn();
  renderWithQueryClient(<Field initial={initial} onChange={onChange} />);
  return { onChange };
}

const trigger = () => screen.getByRole('combobox', { name: 'Date of hand' });
const optionTexts = () =>
  screen.getAllByRole('option').map((o) => o.textContent?.replace(/\s+/g, ' ').trim());

async function search(text: string) {
  fireEvent.click(trigger());
  await screen.findByRole('option', { name: /1240/ });
  fireEvent.change(screen.getByPlaceholderText('Search by label or year...'), {
    target: { value: text },
  });
}

const field = (name: string) => screen.getByLabelText(name) as HTMLInputElement;
const submit = () => screen.getByRole('button', { name: 'Create and select' }) as HTMLButtonElement;

beforeEach(() => {
  getDatesMock.mockReset().mockResolvedValue(DATES);
  createDateMock.mockReset();
});

describe('DateCombobox', () => {
  it('shows each date with its years and picks one', async () => {
    const { onChange } = renderField();
    fireEvent.click(trigger());

    fireEvent.click(await screen.findByRole('option', { name: 's. xii med. 1133–1166' }));

    expect(onChange).toHaveBeenCalledWith(4);
    expect(trigger().textContent).toBe('s. xii med.');
  });

  it('clears the date', async () => {
    const { onChange } = renderField(3);
    fireEvent.click(trigger());

    fireEvent.click(await screen.findByRole('option', { name: 'None' }));

    expect(onChange).toHaveBeenCalledWith(null);
    expect(trigger().textContent).toBe('Select date...');
  });

  it('opens on the current date, so Enter keeps it', async () => {
    const { onChange } = renderField(3);
    fireEvent.click(trigger());

    const current = await screen.findByRole('option', { name: /1240/ });
    expect(current.getAttribute('aria-selected')).toBe('true');
    fireEvent.keyDown(screen.getByPlaceholderText('Search by label or year...'), { key: 'Enter' });
    expect(onChange).toHaveBeenCalledWith(3);
  });

  it('lists the dates overlapping the typed years, closest first, marking the same years', async () => {
    renderField();
    await search('1162 x 1165');

    expect(screen.getByText('Dates in the shared list that overlap 1162–1165')).toBeTruthy();
    expect(optionTexts()).toEqual([
      '1162 X 9 December 1165 same years 1162–1165',
      '1161 X 20 September 1164 1161–1164',
      's. xii med. 1133–1166',
      'Create date “1162 x 1165”',
    ]);
  });

  it('creates the typed date in place with the years read from it, and selects it', async () => {
    const created = { id: 9, date: '1162 x 1165', min_weight: 1162, max_weight: 1165 };
    createDateMock.mockResolvedValue(created);
    const { onChange } = renderField();
    await search('1162 x 1165');

    fireEvent.click(screen.getByRole('option', { name: 'Create date “1162 x 1165”' }));
    expect([field('Date').value, field('Min year').value, field('Max year').value]).toEqual([
      '1162 x 1165',
      '1162',
      '1165',
    ]);
    // The possible duplicates stay in view beside the form.
    expect(screen.getByRole('option', { name: /1162 X 9 December 1165/ })).toBeTruthy();
    // The field names the new date before the refetched list arrives.
    getDatesMock.mockReturnValue(new Promise(() => {}));
    fireEvent.click(submit());

    await waitFor(() => expect(onChange).toHaveBeenCalledWith(9));
    expect(createDateMock).toHaveBeenCalledWith({
      date: '1162 x 1165',
      min_weight: 1162,
      max_weight: 1165,
    });
    expect(trigger().textContent).toBe('1162 x 1165');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('asks for the years a label does not name, and refuses a reversed range', async () => {
    createDateMock.mockResolvedValue({
      id: 9,
      date: 's. xii ex.',
      min_weight: 1175,
      max_weight: 1200,
    });
    renderField();
    await search('s. xii ex.');
    fireEvent.click(screen.getByRole('option', { name: 'Create date “s. xii ex.”' }));

    expect(submit().disabled).toBe(true);
    fireEvent.change(field('Min year'), { target: { value: '1200' } });
    fireEvent.change(field('Max year'), { target: { value: '1175' } });
    expect(screen.getByRole('alert').textContent).toContain('must not be after');
    expect(submit().disabled).toBe(true);

    fireEvent.change(field('Min year'), { target: { value: '1175' } });
    fireEvent.change(field('Max year'), { target: { value: '1200' } });
    fireEvent.click(submit());
    await waitFor(() =>
      expect(createDateMock).toHaveBeenCalledWith({
        date: 's. xii ex.',
        min_weight: 1175,
        max_weight: 1200,
      })
    );
  });

  it('does not create a label that is already listed', async () => {
    renderField();
    await search('1162 × 9 december 1165');
    expect(screen.queryByRole('option', { name: /Create/ })).toBeNull();

    await waitFor(() => expect(screen.getByRole('option', { name: /same years/ })).toBeTruthy());
    fireEvent.change(screen.getByPlaceholderText('Search by label or year...'), {
      target: { value: '124' },
    });
    fireEvent.click(screen.getByRole('option', { name: 'Create date “124”' }));
    fireEvent.change(field('Date'), { target: { value: '1240' } });
    expect(screen.getByRole('alert').textContent).toContain('already in the list');
    expect(submit().disabled).toBe(true);
  });

  it('keeps the form open when the date cannot be created', async () => {
    createDateMock.mockRejectedValue(new Error('nope'));
    const { onChange } = renderField();
    await search('1300');
    fireEvent.click(screen.getByRole('option', { name: 'Create date “1300”' }));
    fireEvent.click(submit());

    await waitFor(() => expect(submit().disabled).toBe(false));
    expect(createDateMock).toHaveBeenCalledTimes(1);
    expect(field('Date').value).toBe('1300');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('offers a retry, not a new date, when the list fails to load', async () => {
    getDatesMock.mockRejectedValueOnce(new Error('down'));
    renderField();
    fireEvent.click(trigger());

    expect(await screen.findByText('Failed to load the dates.')).toBeTruthy();
    expect(screen.queryByRole('option')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('option', { name: /1240/ })).toBeTruthy();
  });
});
