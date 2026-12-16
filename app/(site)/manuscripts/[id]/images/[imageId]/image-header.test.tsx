/** @vitest-environment jsdom */
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { backofficeUrlFor } from '@/lib/backoffice-urls';
import { getDefaultConfig } from '@/lib/site-features';
import { getDefaultModelLabelsConfig } from '@/lib/model-labels';
import type { ManuscriptImage } from '@/types/manuscript-image';

const { tabsMock, pagerMock, fetchAnnotationsMock, fetchManuscriptMock } = vi.hoisted(() => ({
  tabsMock: vi.fn((_props: { counts: Record<string, number> }) => null),
  pagerMock: vi.fn((_props: { images: unknown[] }) => null),
  fetchAnnotationsMock: vi.fn(),
  fetchManuscriptMock: vi.fn(async (): Promise<unknown> => null),
}));

vi.mock('next-intl/server', () => ({ getLocale: async () => 'en' }));
vi.mock('@/lib/site-features-server', () => ({ readSiteFeatures: async () => getDefaultConfig() }));
vi.mock('@/lib/model-labels-server', () => ({
  readModelLabels: async () => getDefaultModelLabelsConfig(),
}));
vi.mock('@/components/manuscript/manuscript-tabs', () => ({ ManuscriptTabs: tabsMock }));
vi.mock('@/components/manuscript/image-pager', () => ({ ImagePager: pagerMock }));
vi.mock('@/services/manuscript-image-tabs', () => ({
  fetchItemPartImages: async () => [
    { id: 8, locus: 'dorse', iiif_image: 'a', item_part: 5 },
    { id: 9, locus: 'fol. 1r', iiif_image: 'b', item_part: 5 },
  ],
}));
vi.mock('@/components/common/backoffice-link', () => ({
  BackofficeLink: ({
    id,
    historicalItemId,
  }: {
    id: string | number;
    historicalItemId?: number;
  }) => <a href={backofficeUrlFor('item-part', id, historicalItemId)}>Backoffice</a>,
}));
vi.mock('@/services/manuscripts', () => ({ fetchManuscript: fetchManuscriptMock }));
vi.mock('@/services/annotations', () => ({ fetchAnnotationsForImage: fetchAnnotationsMock }));

import { ImageHeader } from './image-header';

describe('manuscript image header', () => {
  it("counts the Annotations tab from the image's own payload", async () => {
    const image = {
      id: 9,
      item_part: 5,
      locus: 'fol. 1r',
      number_of_annotations: 12,
    } as ManuscriptImage;

    render(await ImageHeader({ id: '5', imageId: '9', image }));

    expect(tabsMock.mock.calls[0][0].counts).toEqual({ annotations: 12 });
    expect(fetchAnnotationsMock).not.toHaveBeenCalled();
  });

  it("pages through the manuscript's images", async () => {
    const image = { id: 9, item_part: 5, locus: 'fol. 1r' } as ManuscriptImage;

    render(await ImageHeader({ id: '5', imageId: '9', image }));

    expect(pagerMock.mock.calls[0][0].images).toEqual([
      { id: 8, locus: 'dorse', iiif_image: 'a' },
      { id: 9, locus: 'fol. 1r', iiif_image: 'b' },
    ]);
  });

  it.each([
    ['on the part', { historical_item: { id: 3 } }, '/backoffice/manuscripts/3?tab=parts&part=5'],
    ['through the resolver when the manuscript fails to load', null, '/backoffice/item-parts/5'],
  ])('opens the backoffice %s', async (_, manuscript, href) => {
    fetchManuscriptMock.mockResolvedValueOnce(manuscript);
    const image = { id: 9, item_part: 5, locus: '' } as ManuscriptImage;

    render(await ImageHeader({ id: '5', imageId: '9', image }));

    expect(screen.getByRole('link', { name: 'Backoffice' }).getAttribute('href')).toBe(href);
  });
});
