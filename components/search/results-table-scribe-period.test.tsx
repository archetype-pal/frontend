import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { renderWithQueryClient } from '@/test/render';
import type { ScribeListItem } from '@/types/search';
import { ResultsTable } from './results-table';

vi.mock('@/contexts/model-labels-context', () => import('@/test/mocks/model-labels-context'));
vi.mock('next/navigation', () => import('@/test/mocks/next-navigation'));

vi.mock('@/contexts/collection-context', () => ({
  useCollection: () => ({
    isInCollection: () => false,
    addItem: vi.fn(),
    removeItem: vi.fn(),
  }),
}));

describe('ResultsTable scribe period', () => {
  it('sorts scribes by date from the stored Date column', () => {
    const onSort = vi.fn();
    render(
      <ResultsTable results={[]} resultType="scribes" visibleColumns={['Date']} onSort={onSort} />
    );

    fireEvent.click(screen.getByRole('button'));

    expect(onSort).toHaveBeenCalledWith({ sortKey: 'date_min', sortUrl: undefined });
  });

  it('shows a dash for a scribe with no period', () => {
    const scribes: ScribeListItem[] = [
      { id: 1, name: 'Unindexed', period: '', scriptorium: '' },
      { id: 2, name: 'Undated', scriptorium: '' },
    ];
    renderWithQueryClient(
      <ResultsTable results={scribes} resultType="scribes" visibleColumns={['Date']} />
    );

    expect(screen.getAllByRole('cell', { name: '—' })).toHaveLength(2);
  });

  it('marks the scribe period Meilisearch highlighted', () => {
    const scribe = {
      id: 3,
      name: 'Dated',
      period: 's. xii med.',
      date_min: 1140,
      date_max: 1160,
      scriptorium: '',
      _formatted: { period: 's. __hl_start__xii__hl_end__ med.' },
    };
    renderWithQueryClient(
      <ResultsTable
        results={[scribe]}
        resultType="scribes"
        visibleColumns={['Date']}
        highlightKeyword="glasgow"
      />
    );

    expect(screen.getByText('xii', { selector: 'mark' })).toBeTruthy();
  });
});
