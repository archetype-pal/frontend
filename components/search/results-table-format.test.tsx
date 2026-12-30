import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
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

function renderFormat(highlightKeyword?: string) {
  render(
    <ResultsTable
      results={[manuscript]}
      resultType="manuscripts"
      visibleColumns={['Shelfmark', 'Format']}
      highlightKeyword={highlightKeyword}
    />
  );
}

function hover(cell: HTMLElement, scrollWidth: number) {
  vi.useFakeTimers();
  Object.defineProperty(cell, 'scrollWidth', { value: scrollWidth });
  Object.defineProperty(cell, 'clientWidth', { value: 168 });
  fireEvent.pointerMove(cell, { pointerType: 'mouse' });
}

const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

describe('ResultsTable manuscript format column', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('shows the full text of a cut value after one second of hover', () => {
    renderFormat();
    const cell = screen.getByText(format);
    expect(cell.className).toContain('truncate');

    hover(cell, 600);
    wait(900);
    expect(screen.queryByRole('tooltip')).toBeNull();
    wait(100);
    expect(screen.getByRole('tooltip').textContent).toBe(format);
  });

  it('shows no tooltip for a value that fits', () => {
    renderFormat();
    hover(screen.getByText(format), 168);
    wait(2000);
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('still marks a keyword match', () => {
    renderFormat('measurements');
    expect(screen.getByText('measurements').tagName).toBe('MARK');
  });
});
