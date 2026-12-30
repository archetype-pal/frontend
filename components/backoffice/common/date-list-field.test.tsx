import { useState } from 'react';
import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { renderWithQueryClient as render } from '@/test/render';

vi.mock('sonner', () => import('@/test/mocks/sonner'));
vi.mock('@/hooks/backoffice/use-lookups', () => ({ useDates: () => ({ data: DATES }) }));

import { DateListField } from './date-list-field';

const DATES = [
  { id: 1, date: 's. xi1', min_weight: 1000, max_weight: 1050 },
  { id: 2, date: 's. xi med.', min_weight: 1033, max_weight: 1066 },
  { id: 3, date: '1038', min_weight: 1038, max_weight: 1038 },
];

function EditableDateList({ initial }: { initial: number[] }) {
  const [value, setValue] = useState(initial);
  return <DateListField id="probable" value={value} dates={DATES} onChange={setValue} />;
}

describe('DateListField', () => {
  it('removes a chosen date with the button named after it', () => {
    const onChange = vi.fn();
    render(<DateListField id="probable" value={[2, 3]} dates={DATES} onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: 'Remove 1038' }));

    expect(screen.getByText('s. xi med.')).toBeTruthy();
    expect(onChange).toHaveBeenCalledWith([2]);
  });

  it('offers a control to add another date', () => {
    render(<DateListField id="probable" value={[]} dates={DATES} onChange={() => {}} />);

    expect(screen.getByRole('combobox')).toBeTruthy();
    expect(screen.getByText('Add a probable date…')).toBeTruthy();
  });

  it('adds a date, offering neither the attributed date nor a listed one', async () => {
    const onChange = vi.fn();
    render(
      <DateListField id="probable" value={[2]} dates={DATES} attributed={1} onChange={onChange} />
    );

    fireEvent.click(screen.getByRole('combobox'));
    const option = await screen.findByRole('option', { name: /^1038/ });

    expect(screen.getAllByRole('option').map((item) => item.textContent)).toEqual([
      '1038  1038',
      'Create new date',
    ]);
    fireEvent.click(option);
    expect(onChange).toHaveBeenCalledWith([2, 3]);
  });

  it('keeps a chosen date it cannot name visible by its id', () => {
    render(<DateListField id="probable" value={[99]} dates={DATES} onChange={() => {}} />);

    expect(screen.getByRole('button', { name: 'Remove #99' })).toBeTruthy();
  });

  it('keeps keyboard focus in the list when a date is removed', () => {
    render(<EditableDateList initial={[1, 2, 3]} />);

    fireEvent.click(screen.getByRole('button', { name: 'Remove s. xi med.' }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Remove 1038' }));

    fireEvent.click(screen.getByRole('button', { name: 'Remove 1038' }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Remove s. xi1' }));

    fireEvent.click(screen.getByRole('button', { name: 'Remove s. xi1' }));
    expect(document.activeElement).toBe(screen.getByRole('combobox'));
  });
});
