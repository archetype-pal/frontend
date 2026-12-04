import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { ModelLabelsProvider } from '@/contexts/model-labels-context';
import { parseModelLabels, type ModelLabelsConfig } from '@/lib/model-labels';
import type { ResultType } from '@/lib/search-types';
import { ResultsTable } from './results-table';

vi.mock('next/navigation', () => import('@/test/mocks/next-navigation'));

vi.mock('@/contexts/collection-context', () => ({
  useCollection: () => ({
    isInCollection: () => false,
    addItem: vi.fn(),
    removeItem: vi.fn(),
  }),
}));

const SITE_LABELS = parseModelLabels({
  labels: {
    fieldItemDate: { en: 'Manuscript Date', fr: 'Date du manuscrit', de: 'Datum der Handschrift' },
  },
}) as ModelLabelsConfig;

function renderTable(
  resultType: ResultType,
  labels?: ModelLabelsConfig,
  props: { visibleColumns?: string[]; onSort?: (arg: unknown) => void } = {}
) {
  render(
    <ModelLabelsProvider initialConfig={labels}>
      <ResultsTable results={[]} resultType={resultType} {...props} />
    </ModelLabelsProvider>
  );
}

describe('ResultsTable item date name', () => {
  it('heads the item date column Text Date by default', () => {
    renderTable('manuscripts');

    expect(screen.getByRole('columnheader', { name: 'Text Date' })).toBeTruthy();
  });

  it.each(['manuscripts', 'clauses', 'people', 'places'] as const)(
    "heads the %s item date column with the site's name",
    (resultType) => {
      renderTable(resultType, SITE_LABELS);

      expect(screen.getByRole('columnheader', { name: 'Manuscript Date' })).toBeTruthy();
      expect(screen.queryByRole('columnheader', { name: 'Text Date' })).toBeNull();
    }
  );

  it("shows a saved Text Date column under the site's name and sorts it by date", () => {
    const onSort = vi.fn();
    renderTable('manuscripts', SITE_LABELS, { visibleColumns: ['Text Date'], onSort });

    fireEvent.click(screen.getByRole('button', { name: 'Manuscript Date' }));

    expect(onSort).toHaveBeenCalledWith({ sortKey: 'date_min', sortUrl: undefined });
  });

  it.each([
    ['hands', 'Hand Date'],
    ['images', 'Date'],
    ['graphs', 'Document Date'],
    ['texts', 'MS Date'],
  ] as const)('keeps the %s date column headed %s', (resultType, heading) => {
    renderTable(resultType, SITE_LABELS);

    expect(screen.getByRole('columnheader', { name: heading })).toBeTruthy();
    expect(screen.queryByRole('columnheader', { name: 'Manuscript Date' })).toBeNull();
  });
});
