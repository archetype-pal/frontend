import { fireEvent, render, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

vi.mock('@/lib/lightbox-db', () => ({
  saveImage: vi.fn(async () => undefined),
  saveWorkspace: vi.fn(async () => undefined),
  saveAnnotation: vi.fn(async () => undefined),
}));

import { saveAnnotation } from '@/lib/lightbox-db';
import { useLightboxStore } from '@/stores/lightbox-store';
import { LightboxImport } from './lightbox-import';

it('shows the imported images at once, and leaves the original its drawings', async () => {
  const onClose = vi.fn();
  const { container } = render(<LightboxImport onClose={onClose} />);
  const file = new File(
    [
      JSON.stringify({
        workspace: { name: 'Seals' },
        images: [{ imageUrl: 'http://x/1.jpg', annotations: [{ id: 'original', label: 'here' }] }],
      }),
    ],
    'export.json'
  );
  fireEvent.change(container.querySelector('input[type="file"]')!, { target: { files: [file] } });
  await waitFor(() => expect(onClose).toHaveBeenCalled());

  const { images, currentWorkspaceId } = useLightboxStore.getState();
  const [image] = [...images.values()];
  expect(image).toMatchObject({ imageUrl: 'http://x/1.jpg', workspaceId: currentWorkspaceId });
  const [drawing] = vi.mocked(saveAnnotation).mock.calls[0]!;
  expect(drawing).toMatchObject({ imageId: image!.id, label: 'here' });
  expect(drawing.id).not.toBe('original');
});
