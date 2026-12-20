/** @vitest-environment jsdom */
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { renderWithQueryClient } from '@/test/render';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));
vi.mock('@/contexts/auth-context', () => import('@/test/mocks/auth-context'));
vi.mock('@/services/image-texts', () => ({
  fetchImageText: async () => ({
    id: 3,
    item_image: 11,
    type: 'Transcription',
    content: '<p>Text</p>',
    status: 'Draft',
    language: 'la',
    created: '2026-01-01T00:00:00Z',
    modified: '2026-01-01T00:00:00Z',
  }),
  updateImageText: vi.fn(),
  deleteImageText: vi.fn(),
}));
vi.mock('@/services/manuscripts', () => ({
  fetchManuscriptImage: async () => ({ id: 11, item_part: 7, locus: '2r' }),
}));
vi.mock('@/services/backoffice/image-text-history', () => ({
  fetchImageTextHistory: async () => [],
}));
vi.mock('@/components/backoffice/tei-text-editor', () => ({ TeiTextEditor: () => null }));
vi.mock('@/components/backoffice/image-text-transition', () => ({ TransitionPopover: () => null }));
vi.mock('@/components/backoffice/preview-as-public-dialog', () => ({
  PreviewAsPublicDialog: () => null,
}));

import ImageTextEditorPage from './page';

// A promise React already knows is fulfilled, so `use(params)` reads it without suspending.
const resolvedParams = () =>
  Object.assign(Promise.resolve({ textId: '3' }), {
    status: 'fulfilled',
    value: { textId: '3' },
  });

describe('<ImageTextEditorPage>', () => {
  it('links the folio through the item part resolver, not as a manuscript id', async () => {
    renderWithQueryClient(<ImageTextEditorPage params={resolvedParams()} />);

    const link = await screen.findByRole('link', { name: 'folio 2r' });
    expect(link.getAttribute('href')).toBe('/backoffice/item-parts/7');
  });
});
