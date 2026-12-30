import * as React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { SearchableSelect } from './searchable-select';

describe('SearchableSelect', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('moves focus on after a pick, but back to its own button after a clear', async () => {
    const onValueChange = vi.fn();
    const nextRef = React.createRef<HTMLButtonElement>();
    render(
      <>
        <SearchableSelect
          options={[{ value: 'a', label: 'Alpha' }]}
          value={null}
          onValueChange={onValueChange}
          placeholder="Choose"
          focusAfterPickRef={nextRef}
        />
        <button ref={nextRef}>Next</button>
      </>
    );
    const field = screen.getByRole('combobox');

    fireEvent.click(field);
    fireEvent.click(screen.getByRole('option', { name: 'Alpha' }));
    expect(onValueChange).toHaveBeenLastCalledWith('a');
    expect(document.activeElement).toBe(nextRef.current);

    fireEvent.click(field);
    fireEvent.click(screen.getByRole('option', { name: 'Clear selection' }));
    expect(onValueChange).toHaveBeenLastCalledWith(null);
    await waitFor(() => expect(document.activeElement).toBe(field));
  });

  it('ignores a second Enter while the list is still closing', () => {
    // jsdom runs no animations, so give the list one: Radix then keeps it until it ends.
    const computedStyle = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element) =>
      Object.defineProperty(computedStyle(element), 'animationName', {
        get: () => (element as HTMLElement).dataset.state ?? 'none',
      })
    );
    const onValueChange = vi.fn();
    render(
      <SearchableSelect
        options={[{ value: 'a', label: 'Alpha' }]}
        value={null}
        onValueChange={onValueChange}
        placeholder="Choose"
      />
    );

    fireEvent.click(screen.getByRole('combobox'));
    const search = screen.getByPlaceholderText('Search...');
    fireEvent.change(search, { target: { value: 'al' } });
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(search.isConnected).toBe(true);
    fireEvent.keyDown(search, { key: 'Enter' });

    expect(onValueChange.mock.calls).toEqual([['a']]);
  });
});
