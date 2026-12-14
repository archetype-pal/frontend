import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FacetDateRangePanel } from './facet-date-range-panel';

const RANGE: [number, number] = [1093, 1309];

function thumbValues() {
  return screen.getAllByRole('slider').map((thumb) => Number(thumb.getAttribute('aria-valuenow')));
}

function typeWindow(value: string) {
  fireEvent.change(screen.getByLabelText('Text Date range (min x max)'), { target: { value } });
}

function choosePrecision(label: string) {
  fireEvent.keyDown(screen.getByRole('combobox'), { key: 'ArrowDown' });
  fireEvent.click(screen.getByRole('option', { name: label }));
}

function typeYears(value: string) {
  fireEvent.change(screen.getByRole('spinbutton'), { target: { value } });
}

function passDebounce() {
  act(() => {
    vi.advanceTimersByTime(300);
  });
}

describe('<FacetDateRangePanel>', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps the track on its range while the thumbs sit on the applied window', () => {
    render(<FacetDateRangePanel range={RANGE} value={[1150, 1200]} defaultExpanded />);

    expect(thumbValues()).toEqual([1150, 1200]);
    expect(screen.getByText('1093')).toBeTruthy();
    expect(screen.getByText('1309')).toBeTruthy();
  });

  it('moves the thumbs back to the ends once the window is removed', () => {
    const { rerender } = render(
      <FacetDateRangePanel range={RANGE} value={[1150, 1200]} defaultExpanded />
    );
    expect(thumbValues()).toEqual([1150, 1200]);

    rerender(<FacetDateRangePanel range={RANGE} value={RANGE} defaultExpanded />);

    expect(thumbValues()).toEqual([1093, 1309]);
  });

  it('leaves the thumbs alone when its own submitted window comes back', () => {
    const onSearch = vi.fn();
    const { rerender } = render(
      <FacetDateRangePanel range={RANGE} value={[1100, 1250]} defaultExpanded onSearch={onSearch} />
    );
    expect(thumbValues()).toEqual([1100, 1250]);

    typeWindow('1150x1200');
    passDebounce();
    typeWindow('1160x1200');
    rerender(
      <FacetDateRangePanel range={RANGE} value={[1150, 1200]} defaultExpanded onSearch={onSearch} />
    );

    expect(thumbValues()).toEqual([1160, 1200]);
  });

  it('submits the same window again after it was removed', () => {
    const onSearch = vi.fn();
    const { rerender } = render(
      <FacetDateRangePanel range={RANGE} value={RANGE} defaultExpanded onSearch={onSearch} />
    );

    typeWindow('1150x1200');
    passDebounce();
    rerender(
      <FacetDateRangePanel range={RANGE} value={[1150, 1200]} defaultExpanded onSearch={onSearch} />
    );
    rerender(
      <FacetDateRangePanel range={RANGE} value={RANGE} defaultExpanded onSearch={onSearch} />
    );
    typeWindow('1150x1200');
    passDebounce();

    expect(onSearch).toHaveBeenCalledTimes(2);
  });

  it('shows the precision and year difference of the applied filter', () => {
    render(
      <FacetDateRangePanel
        range={RANGE}
        value={RANGE}
        precision="at most"
        diff={20}
        defaultExpanded
      />
    );

    expect(screen.getByRole('combobox').textContent).toBe('at most');
    expect((screen.getByRole('spinbutton') as HTMLInputElement).value).toBe('20');
  });

  it('clears the precision once the filter is removed and applies it again', () => {
    const onSearch = vi.fn();
    const { rerender } = render(
      <FacetDateRangePanel range={RANGE} value={RANGE} defaultExpanded onSearch={onSearch} />
    );

    choosePrecision('at most');
    typeYears('20');
    passDebounce();
    expect(onSearch).toHaveBeenLastCalledWith({
      min: 1093,
      max: 1309,
      precision: 'at most',
      diff: 20,
    });
    rerender(
      <FacetDateRangePanel
        range={RANGE}
        value={RANGE}
        precision="at most"
        diff={20}
        defaultExpanded
        onSearch={onSearch}
      />
    );
    rerender(
      <FacetDateRangePanel range={RANGE} value={RANGE} defaultExpanded onSearch={onSearch} />
    );

    expect(screen.getByRole('combobox').textContent).toBe('None');
    expect((screen.getByRole('spinbutton') as HTMLInputElement).value).toBe('');

    choosePrecision('at most');
    typeYears('20');
    fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

    expect(onSearch).toHaveBeenCalledTimes(2);
  });

  it('keeps a chosen precision while its year difference is still empty', () => {
    const onSearch = vi.fn();
    const { rerender } = render(
      <FacetDateRangePanel range={RANGE} value={RANGE} defaultExpanded onSearch={onSearch} />
    );

    typeWindow('1150x1200');
    choosePrecision('at most');
    passDebounce();
    rerender(
      <FacetDateRangePanel range={RANGE} value={[1150, 1200]} defaultExpanded onSearch={onSearch} />
    );

    expect(screen.getByRole('combobox').textContent).toBe('at most');
    expect(screen.getByRole('spinbutton').hasAttribute('disabled')).toBe(false);
  });

  it('names its toggle and fields after its title', () => {
    render(<FacetDateRangePanel title="Hand Date" range={RANGE} defaultExpanded />);

    expect(screen.getByRole('button', { name: 'Hand Date' })).toBeTruthy();
    expect(screen.getByLabelText('Hand Date range (min x max)')).toBeTruthy();
    expect(screen.getByLabelText('Hand Date year difference')).toBeTruthy();
    expect(screen.getByPlaceholderText('Search hand date...')).toBeTruthy();
  });
});
