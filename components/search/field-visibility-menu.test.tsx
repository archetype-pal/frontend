import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { ModelLabelsProvider } from '@/contexts/model-labels-context';
import { parseModelLabels, type ModelLabelsConfig } from '@/lib/model-labels';
import type { ResultType } from '@/lib/search-types';
import { FieldVisibilityMenu } from './field-visibility-menu';

const SITE_LABELS = parseModelLabels({
  labels: {
    fieldItemDate: { en: 'Manuscript Date', fr: 'Date du manuscrit', de: 'Datum der Handschrift' },
  },
}) as ModelLabelsConfig;

function openMenu({
  resultType = 'manuscripts',
  labels,
  visibleColumns = [],
  onColumnsChange = () => {},
  onFacetsChange = () => {},
}: {
  resultType?: ResultType;
  labels?: ModelLabelsConfig;
  visibleColumns?: string[];
  onColumnsChange?: (next: string[]) => void;
  onFacetsChange?: (next: string[]) => void;
}) {
  render(
    <ModelLabelsProvider initialConfig={labels}>
      <FieldVisibilityMenu
        resultType={resultType}
        visibleColumns={visibleColumns}
        visibleFacets={[]}
        onColumnsChange={onColumnsChange}
        onFacetsChange={onFacetsChange}
        onReset={() => {}}
      />
    </ModelLabelsProvider>
  );
  fireEvent.click(screen.getByRole('button', { name: 'Configure visible fields' }));
}

const section = (heading: string) =>
  within(screen.getByRole('heading', { name: heading }).parentElement as HTMLElement);

describe('FieldVisibilityMenu item date name', () => {
  it('names the item date column and filter Text Date by default', () => {
    openMenu({});

    expect(section('Columns').getByRole('checkbox', { name: 'Text Date' })).toBeTruthy();
    expect(section('Facets').getByRole('checkbox', { name: 'Text Date' })).toBeTruthy();
  });

  it("names them by the site's label and still reports their stored ids", () => {
    const onColumnsChange = vi.fn();
    const onFacetsChange = vi.fn();
    openMenu({ labels: SITE_LABELS, onColumnsChange, onFacetsChange });

    fireEvent.click(section('Columns').getByRole('checkbox', { name: 'Manuscript Date' }));
    fireEvent.click(section('Facets').getByRole('checkbox', { name: 'Manuscript Date' }));

    expect(onColumnsChange).toHaveBeenCalledWith(['Text Date']);
    expect(onFacetsChange).toHaveBeenCalledWith(['text_date']);
    expect(screen.queryByText('Text Date')).toBeNull();
  });

  it("names the Images date column by the site's label and still reports its stored id", () => {
    const onColumnsChange = vi.fn();
    openMenu({ resultType: 'images', labels: SITE_LABELS, onColumnsChange });

    fireEvent.click(section('Columns').getByRole('checkbox', { name: 'Manuscript Date' }));

    expect(onColumnsChange).toHaveBeenCalledWith(['Date']);
    expect(section('Columns').queryByRole('checkbox', { name: 'Date' })).toBeNull();
  });

  it("shows a saved Text Date column as chosen, under the site's name", () => {
    const onColumnsChange = vi.fn();
    openMenu({ labels: SITE_LABELS, visibleColumns: ['Text Date'], onColumnsChange });

    const columns = section('Columns');
    expect(columns.getByText('Manuscript Date')).toBeTruthy();
    fireEvent.click(columns.getByRole('checkbox', { checked: true }));

    expect(onColumnsChange).toHaveBeenCalledWith([]);
  });
});
