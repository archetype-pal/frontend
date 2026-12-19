/** @vitest-environment jsdom */
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { ModelLabelsProvider } from '@/contexts/model-labels-context';
import { parseModelLabels, type ModelLabelsConfig } from '@/lib/model-labels';
import type { SearchOrdering } from '@/lib/search-sort';
import { SortControl } from './sort-control';

const SITE_LABELS = parseModelLabels({
  labels: {
    fieldItemDate: { en: 'Manuscript Date', fr: 'Date du manuscrit', de: 'Datum der Handschrift' },
  },
}) as ModelLabelsConfig;

const ordering: SearchOrdering = {
  current: '-id',
  options: [
    { name: 'shelfmark', text: 'Shelfmark', url: '/search/manuscripts?ordering=shelfmark' },
    { name: '-shelfmark', text: 'Shelfmark', url: '/search/manuscripts?ordering=-shelfmark' },
  ],
};

describe('<SortControl>', () => {
  it('shows a visible label for the sort dropdown', () => {
    render(
      <ModelLabelsProvider>
        <SortControl ordering={ordering} value={null} onChange={vi.fn()} className="inline-flex" />
      </ModelLabelsProvider>
    );

    expect(screen.getByText('Sort by')).toBeTruthy();
    expect(screen.getByLabelText('Sort results by')).toBeTruthy();
    const directionButton = screen.getByRole('button', {
      name: 'Reverse sort order (Ascending)',
    }) as HTMLButtonElement;
    expect(directionButton.disabled).toBe(true);
  });

  const dateOrdering: SearchOrdering = {
    current: '-id',
    options: [
      'date_min',
      '-date_min',
      'date_max',
      '-date_max',
      'manuscript_date_min',
      '-manuscript_date_min',
      'manuscript_date_max',
      '-manuscript_date_max',
    ].map((name) => ({
      name,
      text: name,
      url: `/search?ordering=${name}`,
    })),
  };

  it('gives the chosen sort up to 16rem on large screens, room for a long date name', () => {
    render(
      <ModelLabelsProvider>
        <SortControl ordering={ordering} value="shelfmark" onChange={vi.fn()} />
      </ModelLabelsProvider>
    );

    const trigger = screen.getByRole('combobox', { name: 'Sort results by' });
    expect(trigger.className).toContain('lg:max-w-64');
  });

  it.each([
    ['hands', 'date_min', 'Hand Date (earliest)'],
    ['hands', 'date_max', 'Hand Date (latest)'],
  ])('names the %s %s sort %s', (resultType, value, label) => {
    render(
      <ModelLabelsProvider>
        <SortControl
          ordering={dateOrdering}
          value={value}
          onChange={vi.fn()}
          resultType={resultType}
        />
      </ModelLabelsProvider>
    );

    expect(screen.getByText(label)).toBeTruthy();
  });

  const itemDateOrdering: SearchOrdering = {
    current: '-id',
    options: ['date_min', '-date_min', 'date_max', '-date_max'].map((name) => ({
      name,
      text: name,
      url: `/search?ordering=${name}`,
    })),
  };

  it.each([
    ['manuscripts', undefined, 'date_min', 'Text Date (earliest)'],
    ['graphs', undefined, '-date_max', 'Text Date (latest)'],
    ['images', SITE_LABELS, 'date_min', 'Manuscript Date (earliest)'],
    ['texts', SITE_LABELS, '-date_max', 'Manuscript Date (latest)'],
  ])(
    "names the %s item date sort after the site's item date",
    (resultType, labels, value, label) => {
      render(
        <ModelLabelsProvider initialConfig={labels}>
          <SortControl
            ordering={itemDateOrdering}
            value={value}
            onChange={vi.fn()}
            resultType={resultType}
          />
        </ModelLabelsProvider>
      );

      expect(screen.getByText(label)).toBeTruthy();
    }
  );

  it.each([
    [undefined, 'manuscript_date_min', 'Text Date (earliest)'],
    [SITE_LABELS, 'manuscript_date_min', 'Manuscript Date (earliest)'],
    [SITE_LABELS, '-manuscript_date_max', 'Manuscript Date (latest)'],
  ])("names the hands manuscript date sort after the site's item date", (labels, value, label) => {
    render(
      <ModelLabelsProvider initialConfig={labels}>
        <SortControl ordering={dateOrdering} value={value} onChange={vi.fn()} resultType="hands" />
      </ModelLabelsProvider>
    );

    expect(screen.getByText(label)).toBeTruthy();
  });
});
