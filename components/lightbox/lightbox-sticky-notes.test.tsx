import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';

vi.mock('@/lib/lightbox-db', () => ({
  getWorkspaceStickyNotes: vi.fn(async () => [
    {
      id: 'n',
      workspaceId: 'ws',
      text: 'look',
      color: '#fef9c3',
      position: { x: 100, y: 80 },
      size: { width: 180, height: 120 },
      createdAt: 0,
      updatedAt: 0,
    },
  ]),
  saveStickyNote: vi.fn(async () => undefined),
  deleteStickyNote: vi.fn(async () => undefined),
}));

import { saveStickyNote } from '@/lib/lightbox-db';
import { LightboxStickyNotes } from './lightbox-sticky-notes';

const savedPosition = async () => {
  await waitFor(() => expect(saveStickyNote).toHaveBeenCalled());
  return vi.mocked(saveStickyNote).mock.lastCall![0].position;
};

beforeEach(() => vi.mocked(saveStickyNote).mockClear());

async function renderNote() {
  const { container } = render(
    <div>
      <div className="lightbox-container" />
      <LightboxStickyNotes workspaceId="ws" />
    </div>
  );
  await screen.findByDisplayValue('look');
  // On screen, everything is twice its size.
  const layer = container.querySelector<HTMLElement>('.lightbox-container')!;
  Object.defineProperty(layer, 'offsetWidth', { value: 1000 });
  layer.getBoundingClientRect = () => new DOMRect(0, 0, 2000, 2000);
  const note = container.querySelector<HTMLElement>('[data-note-id]')!;
  note.getBoundingClientRect = () => new DOMRect(200, 160, 360, 240);
  return note.firstElementChild as HTMLElement;
}

it('leaves a note in place when its header is pressed without moving', async () => {
  const header = await renderNote();
  fireEvent.mouseDown(header, { clientX: 210, clientY: 170 });
  fireEvent.mouseUp(document);
  expect(await savedPosition()).toEqual({ x: 100, y: 80 });
});

it('moves a note with the pointer when the lightbox is zoomed', async () => {
  const header = await renderNote();
  fireEvent.mouseDown(header, { clientX: 210, clientY: 170 });
  fireEvent.mouseMove(document, { clientX: 310, clientY: 210 });
  fireEvent.mouseUp(document);
  expect(await savedPosition()).toEqual({ x: 150, y: 100 });
});
