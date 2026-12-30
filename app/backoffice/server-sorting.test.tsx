/** @vitest-environment jsdom */
import { fireEvent, screen, waitFor } from '@testing-library/react';
import type { ComponentType } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import AnnotationsPage from './annotations/page';
import HandsPage from './hands/page';
import ManuscriptsPage from './manuscripts/page';
import PhysicalVolumesPage from './physical-volumes/page';
import PublicationsPage from './publications/page';
import ScribesPage from './scribes/page';
import TrashPage from './trash/page';
import { renderWithQueryClient } from '@/test/render';

const services = vi.hoisted(() => {
  const page = () => Promise.resolve({ count: 120, next: null, previous: null, results: [] });
  return {
    getHistoricalItems: vi.fn(page),
    getCurrentItems: vi.fn(page),
    getGraphs: vi.fn(page),
    getTrashedGraphs: vi.fn(page),
    getHands: vi.fn(page),
    getScribes: vi.fn(page),
    getPublications: vi.fn(page),
  };
});

vi.mock('@/contexts/auth-context', () => import('@/test/mocks/auth-context'));
vi.mock('next/navigation', () => import('@/test/mocks/next-navigation'));
vi.mock('sonner', () => import('@/test/mocks/sonner'));
vi.mock('@/services/backoffice/manuscripts', () => ({
  getHistoricalItems: services.getHistoricalItems,
  getCurrentItems: services.getCurrentItems,
  getRepositories: vi.fn(async () => []),
  deleteCurrentItem: vi.fn(),
}));
vi.mock('@/services/backoffice/scribes', () => ({
  getHands: services.getHands,
  getScribes: services.getScribes,
  createScribe: vi.fn(),
}));
vi.mock('@/services/backoffice/publications', () => ({
  getPublications: services.getPublications,
  updatePublication: vi.fn(),
  deletePublication: vi.fn(),
}));
vi.mock('@/services/backoffice/annotations', () => ({
  getGraphs: services.getGraphs,
  deleteGraph: vi.fn(),
  getTrashedGraphs: services.getTrashedGraphs,
  getTrashActors: vi.fn(async () => []),
  restoreGraph: vi.fn(),
  purgeGraph: vi.fn(),
}));

const renderPage = (Page: ComponentType) => renderWithQueryClient(<Page />, { modelLabels: true });

describe('sorting a backoffice list on the server', () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    {
      list: 'Manuscripts',
      Page: ManuscriptsPage,
      service: services.getHistoricalItems,
      column: 'Shelfmark',
      ordering: 'first_repository_label,first_shelfmark',
    },
    {
      list: 'Manuscripts',
      Page: ManuscriptsPage,
      service: services.getHistoricalItems,
      column: 'Date',
      ordering: 'date__min_weight,date__max_weight',
    },
    {
      list: 'Items',
      Page: PhysicalVolumesPage,
      service: services.getCurrentItems,
      column: 'Repository',
      ordering: 'repository__label',
    },
    {
      list: 'Annotations',
      Page: AnnotationsPage,
      service: services.getGraphs,
      column: 'Allograph',
      ordering: 'allograph__name',
    },
    {
      list: 'Annotations',
      Page: AnnotationsPage,
      service: services.getGraphs,
      column: 'Image',
      ordering:
        'item_image__item_part__current_item__repository__label,item_image__item_part__current_item__shelfmark,item_image__item_part__current_item_locus,item_image__locus',
    },
    {
      list: 'Annotations',
      Page: AnnotationsPage,
      service: services.getGraphs,
      column: 'Type',
      ordering: 'annotation_type',
    },
    {
      list: 'Hands',
      Page: HandsPage,
      service: services.getHands,
      column: 'Item Part',
      ordering:
        'item_part__current_item__repository__label,item_part__current_item__shelfmark,item_part__current_item_locus',
      pageSize: 20,
    },
    {
      list: 'Hands',
      Page: HandsPage,
      service: services.getHands,
      column: 'Script',
      ordering: 'script__name',
      pageSize: 20,
    },
    {
      list: 'Hands',
      Page: HandsPage,
      service: services.getHands,
      column: 'Date',
      ordering: 'date__min_weight,date__max_weight',
      pageSize: 20,
    },
    {
      list: 'Scribes',
      Page: ScribesPage,
      service: services.getScribes,
      column: 'Period',
      ordering: 'period__min_weight,period__max_weight',
      pageSize: 20,
    },
    {
      list: 'Scribes',
      Page: ScribesPage,
      service: services.getScribes,
      column: 'Scriptorium',
      ordering: 'scriptorium__name',
      pageSize: 20,
    },
    {
      list: 'Publications',
      Page: PublicationsPage,
      service: services.getPublications,
      column: 'Status',
      ordering: 'status',
      pageSize: 20,
    },
    {
      list: 'Trash',
      Page: TrashPage,
      service: services.getTrashedGraphs,
      column: 'Image',
      ordering:
        'item_image__item_part__current_item__repository__label,item_image__item_part__current_item__shelfmark,item_image__item_part__current_item_locus,item_image__locus',
    },
    {
      list: 'Trash',
      Page: TrashPage,
      service: services.getTrashedGraphs,
      column: 'Deleted by',
      ordering: 'deleted_by__username',
    },
  ])(
    '$list sorts its $column column by the field it shows, from the first page',
    async ({ Page, service, column, ordering, pageSize = 50 }) => {
      renderPage(Page);
      fireEvent.click(await screen.findByRole('button', { name: 'Go to page 2' }));
      await waitFor(() =>
        expect(service).toHaveBeenLastCalledWith(expect.objectContaining({ offset: pageSize }))
      );

      fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${column}`) }));

      await waitFor(() =>
        expect(service).toHaveBeenLastCalledWith(expect.objectContaining({ offset: 0, ordering }))
      );
    }
  );
});
