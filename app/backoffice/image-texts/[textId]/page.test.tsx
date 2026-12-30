/** @vitest-environment jsdom */
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { renderWithQueryClient } from '@/test/render';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
}));
vi.mock('@/contexts/auth-context', () => import('@/test/mocks/auth-context'));
const server = vi.hoisted(() => ({
  record: {} as Record<string, unknown>,
  finishSave: () => {},
}));
vi.mock('@/services/image-texts', () => ({
  fetchImageText: async () => ({ ...server.record }),
  updateImageText: (_id: number, sent: object) =>
    new Promise((resolve) => {
      server.finishSave = () => resolve((server.record = { ...server.record, ...sent }));
    }),
  deleteImageText: vi.fn(),
}));
vi.mock('@/services/manuscripts', () => ({
  fetchManuscriptImage: async () => ({ id: 11, item_part: 7, locus: '2r' }),
}));
vi.mock('@/services/backoffice/image-text-history', () => ({
  fetchImageTextHistory: async () => [],
}));
vi.mock('@/services/backoffice/review-queue', () => ({
  transitionImageText: async () => {
    server.record = { ...server.record, status: 'Review' };
    return server.record;
  },
}));
vi.mock('@/components/backoffice/tei-text-editor', () => ({
  TeiTextEditor: ({ value, onChange }: { value: string; onChange: (next: string) => void }) => (
    <textarea aria-label="Content" value={value} onChange={(e) => onChange(e.target.value)} />
  ),
}));
vi.mock('@/components/backoffice/image-text-transition', () => ({
  TransitionPopover: ({ onTransition }: { onTransition: (payload: object) => void }) => (
    <button onClick={() => onTransition({ to_status: 'Review' })}>To review</button>
  ),
}));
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

beforeEach(() => {
  server.record = {
    id: 3,
    item_image: 11,
    type: 'Transcription',
    content: '<p>Text</p>',
    status: 'Draft',
    language: 'la',
    created: '2026-01-01T00:00:00Z',
    modified: '2026-01-01T00:00:00Z',
  };
});

async function openEditor() {
  renderWithQueryClient(<ImageTextEditorPage params={resolvedParams()} />);
  const editor = (await screen.findByLabelText('Content')) as HTMLTextAreaElement;
  await waitFor(() => expect(editor.value).toBe('<p>Text</p>'));
  return {
    editor,
    type: (value: string) => fireEvent.change(editor, { target: { value } }),
    save: screen.getByRole<HTMLButtonElement>('button', { name: 'Save' }),
  };
}
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 50)));

describe('<ImageTextEditorPage>', () => {
  it('links the folio through the item part resolver, not as a manuscript id', async () => {
    renderWithQueryClient(<ImageTextEditorPage params={resolvedParams()} />);

    const link = await screen.findByRole('link', { name: 'folio 2r' });
    expect(link.getAttribute('href')).toBe('/backoffice/item-parts/7');
  });

  it('keeps unsaved typing when the status changes', async () => {
    const { editor, type, save } = await openEditor();

    type('<p>Text, corrected</p>');
    fireEvent.click(screen.getByRole('button', { name: 'To review' }));
    await settle();

    // The badge and the field.
    expect(screen.getAllByText('Review')).toHaveLength(2);
    expect(editor.value).toBe('<p>Text, corrected</p>');
    expect(save.disabled).toBe(false);
  });

  it('keeps what is typed while a save is under way', async () => {
    const { editor, type, save } = await openEditor();

    type('<p>One</p>');
    fireEvent.click(save);
    await settle();
    type('<p>One two</p>');
    server.finishSave();
    await settle();
    expect(editor.value).toBe('<p>One two</p>');
    expect(save.disabled).toBe(false);

    fireEvent.click(save);
    await settle();
    server.finishSave();
    await settle();
    expect(server.record.content).toBe('<p>One two</p>');
    expect(save.disabled).toBe(true);
  });
});
