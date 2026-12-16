// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { SearchDistributionPanel } from './search-distribution-panel';

describe('SearchDistributionPanel', () => {
  it('leaves records with no year out of the years', () => {
    render(<SearchDistributionPanel byDate={{ '0': 93, '1124': 5 }} />);

    expect(screen.getByText('1124')).toBeTruthy();
    expect(screen.queryByText('0')).toBeNull();
    expect(screen.queryByText('93')).toBeNull();
  });
});
