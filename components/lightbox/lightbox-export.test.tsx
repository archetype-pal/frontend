import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

const pdf = vi.hoisted(() => ({
  internal: { pageSize: { getWidth: () => 297, getHeight: () => 210 } },
  getImageProperties: () => ({ width: 500, height: 1000 }),
  addImage: vi.fn(),
  addPage: vi.fn(),
  setFontSize: vi.fn(),
  text: vi.fn(),
  save: vi.fn(),
}));
vi.mock('jspdf', () => ({
  default: class {
    constructor() {
      return pdf;
    }
  },
}));

vi.mock('@/contexts/model-labels-context', () => ({
  useModelLabels: () => ({ getLabel: (key: string) => key }),
}));

import { useLightboxStore } from '@/stores/lightbox-store';
import type { LightboxImage } from '@/lib/lightbox-db';
import { LightboxExport } from './lightbox-export';

it('keeps the shape of an image in the PDF', async () => {
  vi.stubGlobal(
    'fetch',
    // jsdom's FileReader takes only its own Blob.
    vi.fn(async () => ({ blob: async () => new Blob(['x']) }))
  );
  const image = { id: 'i', workspaceId: 'ws', imageUrl: 'http://x/1.jpg', metadata: {} };
  useLightboxStore.setState({
    currentWorkspaceId: 'ws',
    images: new Map([['i', image as unknown as LightboxImage]]),
  });
  render(<LightboxExport onClose={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'Export' }));

  await waitFor(() => expect(pdf.save).toHaveBeenCalled());
  const [, , x, y, width, height] = pdf.addImage.mock.calls[0]!;
  expect([x, y, width, height]).toEqual([101, 10, 95, 190]);
  vi.unstubAllGlobals();
});
