import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { ModelLabelsProvider } from '@/contexts/model-labels-context';
import { parseModelLabels, type ModelLabelsConfig } from '@/lib/model-labels';
import type { ResultType } from '@/lib/search-types';
import { SearchActionsMenu } from './search-actions-menu';

const SITE_LABELS = parseModelLabels({
  labels: {
    fieldItemDate: { en: 'Manuscript Date', fr: 'Date du manuscrit', de: 'Datum der Handschrift' },
  },
}) as ModelLabelsConfig;

const dateOrdering = {
  current: '-id',
  options: ['date_min', '-date_min', 'date_max', '-date_max'].map((name) => ({
    name,
    text: name,
    url: `/search?ordering=${name}`,
  })),
};

function openMenu(resultType: ResultType, ordering = dateOrdering, labels?: ModelLabelsConfig) {
  render(
    <ModelLabelsProvider initialConfig={labels}>
      <SearchActionsMenu
        keyword=""
        filterCount={0}
        resultCount={0}
        viewMode="table"
        setViewMode={vi.fn()}
        showGridToggle={false}
        showTimelineToggle={false}
        showDistributionToggle={false}
        hasTimelineData={false}
        distributionEnabled={false}
        advancedEnabled={false}
        onToggleAdvanced={vi.fn()}
        handleExport={vi.fn()}
        handleFormattedExport={vi.fn()}
        exportBusy={false}
        resultType={resultType}
        isResearcher={false}
        ordering={ordering}
        sortValue={null}
        onSortChange={vi.fn()}
      />
    </ModelLabelsProvider>
  );
  fireEvent.pointerDown(screen.getByRole('button', { name: 'Search actions' }), {
    button: 0,
    ctrlKey: false,
  });
}

describe('<SearchActionsMenu> sort section', () => {
  it('names the hands date sorts after the hand', () => {
    openMenu('hands');

    expect(screen.getByRole('menuitem', { name: 'Hand Date (earliest)' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Hand Date (latest)' })).toBeTruthy();
  });

  it("names the hands manuscript date sorts after the site's item date", () => {
    const options = ['manuscript_date_min', 'manuscript_date_max'].map((name) => ({
      name,
      text: name,
      url: `/search?ordering=${name}`,
    }));
    openMenu('hands', { current: '-id', options }, SITE_LABELS);

    expect(screen.getByRole('menuitem', { name: 'Manuscript Date (earliest)' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Manuscript Date (latest)' })).toBeTruthy();
  });

  it('names the item date sorts Text Date by default', () => {
    openMenu('manuscripts');

    expect(screen.getByRole('menuitem', { name: 'Text Date (earliest)' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Text Date (latest)' })).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: /Hand Date/ })).toBeNull();
  });

  it.each(['manuscripts', 'images', 'graphs', 'texts', 'clauses', 'people', 'places'] as const)(
    "names the %s item date sorts after the site's item date",
    (resultType) => {
      openMenu(resultType, dateOrdering, SITE_LABELS);

      expect(screen.getByRole('menuitem', { name: 'Manuscript Date (earliest)' })).toBeTruthy();
      expect(screen.getByRole('menuitem', { name: 'Manuscript Date (latest)' })).toBeTruthy();
      expect(screen.queryByRole('menuitem', { name: /^Date/ })).toBeNull();
    }
  );
});
