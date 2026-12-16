import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ResultsTable } from './results-table';
import type { ResultType } from '@/lib/search-types';

vi.mock('@/contexts/model-labels-context', () => import('@/test/mocks/model-labels-context'));

vi.mock('@/contexts/collection-context', () => ({
  useCollection: () => ({
    isInCollection: () => false,
    addItem: vi.fn(),
    removeItem: vi.fn(),
  }),
}));

describe('ResultsTable headings the search can sort by', () => {
  it.each<[ResultType, string, string]>([
    ['images', 'Locus', 'locus'],
    ['texts', 'Locus', 'locus'],
    ['clauses', 'Locus', 'locus'],
    ['people', 'Name', 'name'],
    ['people', 'Locus', 'locus'],
    ['places', 'Name', 'name'],
    ['places', 'Locus', 'locus'],
  ])('%s sorts by its %s column from the heading', (resultType, column, attribute) => {
    const onSort = vi.fn();
    render(
      <ResultsTable
        results={[{ id: 1, name: 'Ada', locus: 'fol. 1r' } as never]}
        resultType={resultType}
        visibleColumns={[column]}
        ordering={{
          current: 'id',
          options: [{ name: attribute, text: column, url: `?ordering=${attribute}` }],
        }}
        onSort={onSort}
      />
    );

    const header = screen.getByRole('columnheader', { name: new RegExp(column) });
    fireEvent.click(within(header).getByRole('button'));

    expect(onSort).toHaveBeenCalledWith({
      sortKey: `${attribute}_exact`,
      sortUrl: `?ordering=${attribute}`,
    });
  });
});
