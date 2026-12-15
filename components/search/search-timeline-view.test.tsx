// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { SearchTimelineView } from './search-timeline-view';

const bars = () => screen.queryAllByRole('button').map((bar) => bar.getAttribute('aria-label'));

describe('SearchTimelineView', () => {
  it('leaves undated records off the axis and reports them beside the chart', () => {
    const onApplyRange = vi.fn();
    render(
      <SearchTimelineView
        dateDistribution={{ '0': 16, '1095': 2, '1124': 5, '1129': 1 }}
        onApplyRange={onApplyRange}
      />
    );

    expect(bars()).toEqual(['Filter results for 1090s', 'Filter results for 1120s']);
    expect(screen.getByText('Undated and not shown: 16')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Filter results for 1120s' }));
    expect(onApplyRange).toHaveBeenCalledWith(1120, 1129);
  });

  it('says nothing about undated records when there are none', () => {
    render(<SearchTimelineView dateDistribution={{ '1095': 2 }} onApplyRange={vi.fn()} />);

    expect(screen.queryByText(/Undated/)).toBeNull();
  });

  it('is unavailable when every record is undated', () => {
    render(<SearchTimelineView dateDistribution={{ '0': 16 }} onApplyRange={vi.fn()} />);

    expect(bars()).toEqual([]);
    expect(screen.getByText('Timeline unavailable')).toBeTruthy();
  });
});
