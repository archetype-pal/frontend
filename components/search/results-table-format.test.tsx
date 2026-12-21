import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ResultsTable } from './results-table';
import type { ManuscriptListItem } from '@/types/search';

vi.mock('@/contexts/model-labels-context', () => import('@/test/mocks/model-labels-context'));

const format =
  "If you know the measurements of this charter, we'd be grateful if you'd share them with us";

const manuscript: ManuscriptListItem = {
  id: 1,
  repository_name: 'British Library',
  repository_city: 'London',
  shelfmark: 'Add 1',
  catalogue_numbers: [],
  date: '1100',
  type: 'Charter',
  number_of_images: 0,
  issuer_name: '',
  named_beneficiary: '',
  format,
};

describe('ResultsTable manuscript format column', () => {
  it('truncates the format and keeps the full text on hover', () => {
    render(
      <ResultsTable
        results={[manuscript]}
        resultType="manuscripts"
        visibleColumns={['Shelfmark', 'Format']}
      />
    );

    const cell = screen.getByTitle(format);
    expect(cell.textContent).toBe(format);
    expect(cell.className).toContain('truncate');
  });

  it('still marks a keyword match', () => {
    render(
      <ResultsTable
        results={[manuscript]}
        resultType="manuscripts"
        visibleColumns={['Shelfmark', 'Format']}
        highlightKeyword="measurements"
      />
    );

    expect(screen.getByTitle(format).querySelector('mark')?.textContent).toBe('measurements');
  });
});
