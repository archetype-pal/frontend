import { describe, expect, it, vi } from 'vitest';

import { manuscriptToCompareItem, resolveCompareItems } from './manuscript-compare';
import type { ManuscriptListItem } from '@/types/search';

function item(overrides: Partial<ManuscriptListItem> = {}): ManuscriptListItem {
  return {
    id: 5,
    display_label: 'BL Additional Ch. 19795',
    repository_name: 'British Library',
    repository_city: 'London',
    shelfmark: 'Add. Ch. 19795',
    catalogue_numbers: [],
    date: '',
    type: '',
    number_of_images: 2,
    issuer_name: '',
    named_beneficiary: '',
    ...overrides,
  };
}

describe('manuscriptToCompareItem', () => {
  it('maps the search result fields onto a CompareItem', () => {
    expect(manuscriptToCompareItem(item())).toEqual({
      itemPartId: 5,
      displayLabel: 'BL Additional Ch. 19795',
      shelfmark: 'Add. Ch. 19795',
      repositoryLabel: 'British Library',
    });
  });

  it('falls back to the shelfmark when display_label is missing', () => {
    expect(manuscriptToCompareItem(item({ display_label: undefined })).displayLabel).toBe(
      'Add. Ch. 19795'
    );
  });

  it('falls back to a numbered label when neither is set', () => {
    expect(
      manuscriptToCompareItem(item({ display_label: undefined, shelfmark: '' })).displayLabel
    ).toBe('Manuscript #5');
  });
});

describe('resolveCompareItems', () => {
  const detail = (id: number) => ({
    id,
    display_label: `  Charter ${id} `,
    current_item: { shelfmark: `MS ${id}`, repository: { label: 'NRS' } },
  });

  it('reuses known labels, fetches the rest, and reports what could not be loaded', async () => {
    const fetchItem = vi.fn(async (path: string) => {
      if (path.endsWith('/2/')) return new Response(JSON.stringify(detail(2)), { status: 200 });
      if (path.endsWith('/3/')) return new Response('', { status: 404 });
      throw new Error('network');
    });
    const known = [{ itemPartId: 1, displayLabel: 'Known' }];

    const result = await resolveCompareItems([1, 2, 3, 4], known, fetchItem);

    expect(result.items).toEqual([
      { itemPartId: 1, displayLabel: 'Known' },
      { itemPartId: 2, displayLabel: 'Charter 2', shelfmark: 'MS 2', repositoryLabel: 'NRS' },
    ]);
    expect(result.missing).toEqual([3, 4]);
    expect(fetchItem).toHaveBeenCalledTimes(3);
    expect(fetchItem).toHaveBeenCalledWith('/api/v1/manuscripts/item-parts/2/');
  });
});
