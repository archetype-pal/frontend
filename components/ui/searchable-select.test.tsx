import * as React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { SearchableSelect } from './searchable-select';

describe('SearchableSelect', () => {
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
});
