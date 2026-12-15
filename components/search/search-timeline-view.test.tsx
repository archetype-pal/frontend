// @vitest-environment jsdom
import type { ComponentProps } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { describe, expect, it, vi } from 'vitest';

import en from '@/messages/en.json';
import { SearchTimelineView } from './search-timeline-view';

const renderTimeline = (props: ComponentProps<typeof SearchTimelineView>) =>
  render(
    <NextIntlClientProvider locale="en" messages={en}>
      <SearchTimelineView {...props} />
    </NextIntlClientProvider>
  );

const bars = () => screen.queryAllByRole('button').map((bar) => bar.getAttribute('aria-label'));

describe('SearchTimelineView', () => {
  it('leaves records with no year off the axis and reports them beside the chart', () => {
    const onApplyRange = vi.fn();
    renderTimeline({
      dateDistribution: { '0': 16, '1095': 2, '1124': 5, '1129': 1 },
      onApplyRange,
    });

    expect(bars()).toEqual(['Filter results for 1090s', 'Filter results for 1120s']);
    expect(screen.getByText('Not shown (no year recorded): 16')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Filter results for 1120s' }));
    expect(onApplyRange).toHaveBeenCalledWith(1120, 1129);
  });

  it('omits the count when every record has a year', () => {
    renderTimeline({ dateDistribution: { '1095': 2 }, onApplyRange: vi.fn() });

    expect(screen.queryByText(/Not shown/)).toBeNull();
  });

  it('is unavailable when no record has a year', () => {
    renderTimeline({ dateDistribution: { '0': 16 }, onApplyRange: vi.fn() });

    expect(bars()).toEqual([]);
    expect(screen.getByText('Timeline unavailable')).toBeTruthy();
  });
});
