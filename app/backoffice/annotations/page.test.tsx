import { screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import AnnotationsPage from './page';
import { renderWithQueryClient } from '@/test/render';
import type { GraphItem } from '@/types/backoffice';

const { getGraphs } = vi.hoisted(() => ({ getGraphs: vi.fn() }));

vi.mock('@/contexts/auth-context', () => import('@/test/mocks/auth-context'));
vi.mock('sonner', () => import('@/test/mocks/sonner'));
vi.mock('@/services/backoffice/annotations', () => ({ getGraphs, deleteGraph: vi.fn() }));

const textRegion: GraphItem = {
  id: 7,
  item_image: 3,
  image_display: 'Durham MS 1 fol. 2r',
  historical_item: 1,
  annotation: {},
  annotation_type: 'text',
  allograph: null,
  allograph_name: null,
  hand: null,
  hand_name: null,
  positions: [],
  graphcomponent_set: [],
  created: null,
  deleted_at: null,
  deleted_by: null,
};

describe('<AnnotationsPage>', () => {
  it('shows a dash, and no hand link, for an annotation with no allograph or hand', async () => {
    getGraphs.mockResolvedValue({ count: 1, next: null, previous: null, results: [textRegion] });
    renderWithQueryClient(<AnnotationsPage />);
    await screen.findByText('#7');

    const headings = screen.getAllByRole('columnheader').map((heading) => heading.textContent);
    const [, row] = screen.getAllByRole('row');
    const cells = within(row).getAllByRole('cell');
    const cell = (column: string) => cells[headings.indexOf(column)];

    expect(cell('Allograph').textContent).toBe('—');
    expect(cell('Hand').textContent).toBe('—');
    expect(within(cell('Hand')).queryByRole('link')).toBeNull();
  });
});
