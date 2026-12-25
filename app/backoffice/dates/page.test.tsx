/** @vitest-environment jsdom */
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueryClient } from '@/test/render';

const updateDate = vi.fn();
vi.mock('@/contexts/auth-context', () => import('@/test/mocks/auth-context'));
vi.mock('sonner', () => import('@/test/mocks/sonner'));
vi.mock('@/services/backoffice/manuscripts', () => ({
  getDates: async () => [{ id: 10, date: 's. xii ex.', min_weight: 1175, max_weight: 1200 }],
  createDate: vi.fn(),
  deleteDate: vi.fn(),
  updateDate: (...args: unknown[]) => updateDate(...args),
}));

import DatesPage from './page';

async function type(value: string) {
  renderWithQueryClient(<DatesPage />, { modelLabels: true, tooltip: true });
  fireEvent.click(await screen.findByText('1175'));
  const input = await screen.findByDisplayValue('1175');
  fireEvent.change(input, { target: { value } });
  fireEvent.keyDown(input, { key: 'Enter' });
  await waitFor(() => expect(updateDate).toHaveBeenCalled());
  return updateDate.mock.calls[0];
}

beforeEach(() => {
  updateDate.mockReset();
  updateDate.mockResolvedValue({});
});

describe('DatesPage', () => {
  it('saves a year as a number', async () => {
    expect(await type('1180')).toEqual([10, { min_weight: 1180 }]);
  });

  it('does not turn an emptied year into 0', async () => {
    expect(await type('')).toEqual([10, { min_weight: '' }]);
  });
});
