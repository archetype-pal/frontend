/** @vitest-environment jsdom */
import * as React from 'react';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { backofficeKeys } from '@/lib/backoffice/query-keys';
import type { ItemPartImage } from '@/types/backoffice';

const updateItemImageMock = vi.fn();
vi.mock('@/services/backoffice/manuscripts', () => ({
  updateItemImage: (...args: unknown[]) => updateItemImageMock(...args),
  deleteItemImage: vi.fn(),
}));

const searchItemPartsMock = vi.fn();
vi.mock('@/services/tei-ref-search', () => ({
  searchItemParts: (...args: unknown[]) => searchItemPartsMock(...args),
}));

vi.mock('@/components/backoffice/common/iiif-thumbnail', () => ({
  IiifThumbnail: () => null,
}));

import { ItemImageEditDialog } from './item-image-edit-dialog';
import { renderWithQueryClient } from '@/test/render';

const IMAGE: ItemPartImage = {
  id: 1,
  image: null,
  image_path: 'uploads/f1r.jp2',
  locus: 'f.1r',
  tags: [],
  rights_statement: '',
  attribution: '© The Photographer',
  text_count: 0,
};

function renderDialog(image: Partial<ItemPartImage> = {}) {
  const { client } = renderWithQueryClient(
    <ItemImageEditDialog
      open
      onOpenChange={() => {}}
      image={{ ...IMAGE, ...image }}
      historicalItemId={3}
      itemPartId={5}
      itemPartLabel="Current part"
    />
  );
  const invalidateSpy = vi.spyOn(client, 'invalidateQueries');
  return { invalidateSpy };
}

beforeEach(() => {
  updateItemImageMock.mockReset();
  updateItemImageMock.mockResolvedValue({});
  searchItemPartsMock.mockReset();
  searchItemPartsMock.mockResolvedValue([
    { id: 5, display_label: 'Current part', number_of_images: 3 },
    { id: 9, display_label: 'Cotton Ch. 1', number_of_images: 2 },
  ]);
});

describe('ItemImageEditDialog item part', () => {
  it('does not send item_part when the part is unchanged', async () => {
    renderDialog();

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(updateItemImageMock).toHaveBeenCalledTimes(1));
    expect(updateItemImageMock.mock.calls[0][1]).not.toHaveProperty('item_part');
  });

  it('moves the image to the part picked from the search', async () => {
    const { invalidateSpy } = renderDialog({ sequence: 2 });

    fireEvent.click(screen.getByText('Current part').closest('button')!);
    fireEvent.change(screen.getByPlaceholderText('Search manuscripts…'), {
      target: { value: 'cotton' },
    });
    const option = await screen.findByRole('option', { name: /Cotton Ch\. 1/ });
    // The part the image is already on is not offered as a destination.
    expect(screen.queryByRole('option', { name: /Current part/ })).toBeNull();

    fireEvent.click(option);
    expect(screen.getByText('Saving moves this image to Cotton Ch. 1.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(updateItemImageMock).toHaveBeenCalledWith(
        1,
        // Its old position says nothing about the new part.
        expect.objectContaining({ item_part: 9, sequence: null })
      )
    );
    await waitFor(() =>
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: backofficeKeys.manuscripts.all() })
    );
  });

  it('tells apart parts that share a label', async () => {
    searchItemPartsMock.mockResolvedValue([
      { id: 1, display_label: 'BL Add. Ch. 1', number_of_images: 1 },
      { id: 26, display_label: 'BL Add. Ch. 1', number_of_images: 0, date: '1080s' },
    ]);
    renderDialog();

    fireEvent.click(screen.getByText('Current part').closest('button')!);
    fireEvent.change(screen.getByPlaceholderText('Search manuscripts…'), {
      target: { value: 'bl' },
    });

    expect(await screen.findByText('#1 · 1 image')).toBeTruthy();
    expect(screen.getByText('#26 · 0 images · 1080s')).toBeTruthy();
  });
});

describe('ItemImageEditDialog copyright notice', () => {
  it('sends the override, and an emptied one so the image inherits again', async () => {
    renderDialog();

    const notice = screen.getByLabelText('Copyright notice') as HTMLInputElement;
    expect(notice.value).toBe('© The Photographer');
    fireEvent.change(notice, { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Rights statement URL'), {
      target: { value: 'https://creativecommons.org/publicdomain/mark/1.0/' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(updateItemImageMock).toHaveBeenCalledWith(
        1,
        expect.objectContaining({
          attribution: '',
          rights_statement: 'https://creativecommons.org/publicdomain/mark/1.0/',
        })
      )
    );
  });
});

describe('ItemImageEditDialog position', () => {
  it.each([
    [undefined, '', '3', 3],
    [3, '3', '', null],
    [3, '3', '-4x', 4],
  ])('from %o, shown as %o, typing %o sends %o', async (saved, shown, typed, sent) => {
    renderDialog({ sequence: saved });
    const position = screen.getByLabelText('Position') as HTMLInputElement;
    expect(position.value).toBe(shown);

    fireEvent.change(position, { target: { value: typed } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() =>
      expect(updateItemImageMock).toHaveBeenCalledWith(
        1,
        expect.objectContaining({ sequence: sent })
      )
    );
  });
});
