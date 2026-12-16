import * as React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { vi } from 'vitest';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createRoot } from 'react-dom/client';
import { fireEvent, render, screen } from '@testing-library/react';
import { act } from 'react';
import { DynamicFacets } from './dynamic-facets';
import { ModelLabelsProvider } from '@/contexts/model-labels-context';
import { parseModelLabels, type ModelLabelsConfig } from '@/lib/model-labels';
import type { FacetData } from '@/types/facets';
import type { ActiveFacetTag } from '@/lib/search-query';

vi.mock('@/contexts/search-context', () => ({
  useSearchContext: () => ({
    suggestionsPool: [],
    getServerSuggestions: vi.fn().mockResolvedValue([]),
    setSuggestionsPool: vi.fn(),
    loadGlobalSuggestions: vi.fn(),
  }),
}));

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
}

function withProviders(ui: React.ReactElement, labels?: ModelLabelsConfig) {
  return (
    <QueryClientProvider client={createTestQueryClient()}>
      <ModelLabelsProvider initialConfig={labels}>{ui}</ModelLabelsProvider>
    </QueryClientProvider>
  );
}

function expandPanel(container: HTMLElement, facetKey: string) {
  const toggle = container.querySelector(`#panel-${facetKey} button[aria-expanded="false"]`);
  expect(toggle).not.toBeNull();
  act(() => {
    toggle?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
}

describe('DynamicFacets', () => {
  it('renders active filters section above keyword search', () => {
    const facets: FacetData = {
      repository_name: {
        kind: 'list',
        items: [{ label: 'Durham', value: 'Durham', count: 12, href: '' }],
      },
    };

    const html = renderToStaticMarkup(
      withProviders(
        <DynamicFacets
          facets={facets}
          searchType="manuscripts"
          keyword=""
          activeTags={[
            {
              id: 'repository_name:Durham',
              facetKey: 'repository_name',
              value: 'Durham',
              label: 'Repository: Durham',
            },
          ]}
          onKeywordChange={() => {}}
          onKeywordSubmit={() => {}}
          selectedFacets={['repository_name_exact:Durham']}
          onFacetClick={() => {}}
          onClearAllFilters={() => {}}
          baseFacetURL="http://localhost:8000/api/v1/search/item-parts/facets"
        />
      )
    );

    const activeFiltersIndex = html.indexOf('Active filters');
    const keywordIndex = html.indexOf('Keyword');
    expect(activeFiltersIndex).toBeGreaterThan(-1);
    expect(keywordIndex).toBeGreaterThan(-1);
    expect(activeFiltersIndex).toBeLessThan(keywordIndex);
  });

  it('calls onFacetClick with deselect payload when removing active filter chip', () => {
    const onFacetClick = vi.fn();
    const facets: FacetData = {
      repository_name: {
        kind: 'list',
        items: [{ label: 'Durham', value: 'Durham', count: 12, href: '' }],
      },
    };
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(
        withProviders(
          <DynamicFacets
            facets={facets}
            searchType="manuscripts"
            keyword=""
            activeTags={[
              {
                id: 'repository_name:Durham',
                facetKey: 'repository_name',
                value: 'Durham',
                label: 'Repository: Durham',
              },
            ]}
            onKeywordChange={() => {}}
            onKeywordSubmit={() => {}}
            selectedFacets={['repository_name_exact:Durham']}
            onFacetClick={onFacetClick}
            onClearAllFilters={() => {}}
            baseFacetURL="http://localhost:8000/api/v1/search/item-parts/facets"
          />
        )
      );
    });

    const removeButton = container.querySelector('button[aria-label="Remove Repository: Durham"]');
    expect(removeButton).not.toBeNull();

    act(() => {
      removeButton?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(onFacetClick).toHaveBeenCalledWith('', {
      type: 'deselectFacet',
      facetKey: 'repository_name',
      value: 'Durham',
    });

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it('removes keyword and date chips via onRemoveTag callback', () => {
    const onRemoveTag = vi.fn();
    const facets: FacetData = {
      repository_name: {
        kind: 'list',
        items: [{ label: 'Durham', value: 'Durham', count: 12, href: '' }],
      },
    };
    const activeTags: ActiveFacetTag[] = [
      { id: '__keyword__', facetKey: '__keyword__', value: 'DCD', label: 'Keyword: DCD' },
      { id: '__date__', facetKey: '__date__', value: '1100 - 1200', label: 'Date: 1100 - 1200' },
    ];
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(
        withProviders(
          <DynamicFacets
            facets={facets}
            searchType="manuscripts"
            keyword="draft text"
            activeTags={activeTags}
            onKeywordChange={() => {}}
            onKeywordSubmit={() => {}}
            onRemoveTag={onRemoveTag}
            selectedFacets={[]}
            onFacetClick={() => {}}
            onClearAllFilters={() => {}}
            baseFacetURL="http://localhost:8000/api/v1/search/item-parts/facets"
          />
        )
      );
    });

    const keywordRemove = container.querySelector('button[aria-label="Remove Keyword: DCD"]');
    const dateRemove = container.querySelector('button[aria-label="Remove Date: 1100 - 1200"]');
    expect(keywordRemove).not.toBeNull();
    expect(dateRemove).not.toBeNull();

    act(() => {
      keywordRemove?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      dateRemove?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(onRemoveTag).toHaveBeenCalledTimes(2);
    expect(onRemoveTag).toHaveBeenNthCalledWith(1, activeTags[0]);
    expect(onRemoveTag).toHaveBeenNthCalledWith(2, activeTags[1]);

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it('surfaces an excluded value as a revertible strip inside its facet panel', () => {
    const onFacetClick = vi.fn();
    const facets: FacetData = {
      repository_name: {
        kind: 'list',
        items: [{ label: 'Durham', value: 'Durham', count: 12, href: '' }],
      },
    };
    // British Library is excluded and (realistically) absent from the distribution.
    const activeTags: ActiveFacetTag[] = [
      {
        id: '__not__:repository_name:British Library',
        facetKey: 'repository_name',
        value: 'British Library',
        label: 'NOT Repository: British Library',
        exclude: true,
      },
    ];
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(
        withProviders(
          <DynamicFacets
            facets={facets}
            searchType="manuscripts"
            keyword=""
            activeTags={activeTags}
            onKeywordChange={() => {}}
            onKeywordSubmit={() => {}}
            selectedFacets={[]}
            onFacetClick={onFacetClick}
            onClearAllFilters={() => {}}
            baseFacetURL="http://localhost:8000/api/v1/search/item-parts/facets"
          />
        )
      );
    });

    expect(
      container.querySelector('button[aria-label="Stop excluding British Library"]')
    ).toBeNull();
    expandPanel(container, 'repository_name');

    const revert = container.querySelector('button[aria-label="Stop excluding British Library"]');
    expect(revert).not.toBeNull();

    act(() => {
      revert?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onFacetClick).toHaveBeenCalledWith('', {
      type: 'removeExclusion',
      facetKey: 'repository_name',
      value: 'British Library',
    });

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  // The msDesc extractor indexes ODD codes (perg, textualisNorthern, flourInit)
  // because the code is the filter identity; the rail must gloss them with the
  // labels the authoring dropdowns already use, without changing what a click
  // filters on. Values outside the (type="semi") ODD lists stay as authored.
  it('renders msDesc facet values with their ODD labels but filters on the raw code', () => {
    const onFacetClick = vi.fn();
    const facets: FacetData = {
      material: {
        kind: 'list',
        items: [{ label: 'perg', value: 'perg', count: 12, href: '' }],
      },
      script: {
        kind: 'list',
        items: [
          { label: 'textualisNorthern', value: 'textualisNorthern', count: 7, href: '' },
          { label: 'charterHandNotInTheOdd', value: 'charterHandNotInTheOdd', count: 1, href: '' },
        ],
      },
      origin_place: {
        kind: 'list',
        items: [{ label: 'Kelso', value: 'Kelso', count: 4, href: '' }],
      },
    };
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    act(() => {
      root.render(
        withProviders(
          <DynamicFacets
            facets={facets}
            searchType="manuscripts"
            keyword=""
            activeTags={[]}
            onKeywordChange={() => {}}
            onKeywordSubmit={() => {}}
            selectedFacets={[]}
            onFacetClick={onFacetClick}
            onClearAllFilters={() => {}}
            baseFacetURL="http://localhost:8000/api/v1/search/item-parts/facets"
          />
        )
      );
    });
    expandPanel(container, 'material');
    expandPanel(container, 'script');
    expandPanel(container, 'origin_place');

    expect(container.textContent).toContain('Parchment (vellum)');
    expect(container.textContent).toContain('Gothic textualis (Northern)');
    expect(container.textContent).not.toContain('perg');
    // Unlisted (semi-open) values and authored place names are shown verbatim.
    expect(container.textContent).toContain('charterHandNotInTheOdd');
    expect(container.textContent).toContain('Kelso');

    const materialOption = container.querySelector('button[aria-label="Parchment (vellum), 12"]');
    expect(materialOption).not.toBeNull();

    act(() => {
      materialOption?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onFacetClick).toHaveBeenCalledWith(
      'http://localhost:8000/api/v1/search/item-parts/facets',
      {
        type: 'selectFacet',
        facetKey: 'material',
        value: 'perg',
      }
    );

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it('collapses opened panels when the search type changes', () => {
    const facets: FacetData = {
      repository_name: {
        kind: 'list',
        items: [{ label: 'Durham', value: 'Durham', count: 12, href: '' }],
      },
    };
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    const renderFor = (searchType: 'manuscripts' | 'images') =>
      act(() => {
        root.render(
          withProviders(
            <DynamicFacets
              facets={facets}
              searchType={searchType}
              keyword=""
              activeTags={[]}
              onKeywordChange={() => {}}
              onKeywordSubmit={() => {}}
              selectedFacets={[]}
              onFacetClick={() => {}}
              onClearAllFilters={() => {}}
              baseFacetURL="http://localhost:8000/api/v1/search/item-parts/facets"
            />
          )
        );
      });

    renderFor('manuscripts');
    expandPanel(container, 'repository_name');
    expect(
      container.querySelector('#panel-repository_name button[aria-expanded="true"]')
    ).not.toBeNull();

    renderFor('images');
    expect(
      container.querySelector('#panel-repository_name button[aria-expanded="false"]')
    ).not.toBeNull();

    act(() => {
      root.unmount();
    });
    container.remove();
  });

  describe('date range facet', () => {
    const BASE_URL = 'http://localhost:8000/api/v1/search/item-parts/facets';
    const facets: FacetData = {
      text_date: { kind: 'range', range: [1093, 1309], defaultValue: [1093, 1309] },
    };

    function renderDateFacet(
      dateParams: Record<string, string>,
      onFacetClick: (arg: string) => void = () => {},
      dateFacets: FacetData = facets
    ) {
      render(
        withProviders(
          <DynamicFacets
            facets={dateFacets}
            searchType="manuscripts"
            keyword=""
            activeTags={[]}
            onKeywordChange={() => {}}
            onKeywordSubmit={() => {}}
            selectedFacets={[]}
            dateParams={dateParams}
            onFacetClick={onFacetClick}
            onClearAllFilters={() => {}}
            baseFacetURL={BASE_URL}
          />
        )
      );
      fireEvent.click(screen.getByRole('button', { name: 'Text Date' }));
    }

    it('puts the thumbs on the window in the query', () => {
      renderDateFacet({ min_date: '1150', max_date: '1200' });

      expect(
        screen.getAllByRole('slider').map((thumb) => thumb.getAttribute('aria-valuenow'))
      ).toEqual(['1150', '1200']);
    });

    it('puts the precision and year difference in the query on the panel', () => {
      renderDateFacet({
        min_date: '1150',
        max_date: '1200',
        at_most_or_least: 'at most',
        date_diff: '20',
      });

      expect((screen.getByRole('spinbutton') as HTMLInputElement).value).toBe('20');
    });

    it('filters by a window narrower than the range', () => {
      const onFacetClick = vi.fn();
      renderDateFacet({}, onFacetClick);

      fireEvent.change(screen.getByLabelText('Text Date range (min x max)'), {
        target: { value: '1150x1200' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

      expect(onFacetClick).toHaveBeenCalledWith(`${BASE_URL}?min_date=1150&max_date=1200`, {
        type: 'mergeDateParams',
        field: 'date',
      });
    });

    it('drops the date filter when the window is back on the whole range', () => {
      const onFacetClick = vi.fn();
      renderDateFacet({ min_date: '1150', max_date: '1200' }, onFacetClick);

      fireEvent.click(screen.getByRole('button', { name: 'Reset' }));

      expect(onFacetClick).toHaveBeenCalledWith(BASE_URL, {
        type: 'mergeDateParams',
        field: 'date',
      });
    });

    describe("named by the site's item date label", () => {
      const siteLabels = parseModelLabels({
        labels: {
          fieldItemDate: {
            en: 'Manuscript Date',
            fr: 'Date du manuscrit',
            de: 'Datum der Handschrift',
          },
        },
      }) as ModelLabelsConfig;

      function renderNamed(searchType: 'manuscripts' | 'hands') {
        render(
          withProviders(
            <DynamicFacets
              facets={facets}
              searchType={searchType}
              keyword=""
              activeTags={[]}
              onKeywordChange={() => {}}
              onKeywordSubmit={() => {}}
              selectedFacets={[]}
              dateParams={{}}
              onFacetClick={() => {}}
              onClearAllFilters={() => {}}
              baseFacetURL={BASE_URL}
            />,
            siteLabels
          )
        );
      }

      it("titles the filter and its controls with the site's name", () => {
        renderNamed('manuscripts');

        fireEvent.click(screen.getByRole('button', { name: 'Manuscript Date' }));

        expect(screen.getByLabelText('Manuscript Date range (min x max)')).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Text Date' })).toBeNull();
      });

      it("keeps Hand Date on Hands, whose filter is the hand's own date", () => {
        renderNamed('hands');

        expect(screen.getByRole('button', { name: 'Hand Date' })).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Manuscript Date' })).toBeNull();
      });
    });

    describe('on Graphs', () => {
      const GRAPHS_URL = 'http://localhost:8000/api/v1/search/graphs/facets';

      function renderHandDate(
        dateParams: Record<string, string>,
        onFacetClick: (arg: string) => void = () => {},
        handDate: FacetData['hand_date'] = {
          kind: 'range',
          range: [780, 1200],
          defaultValue: [780, 1200],
        }
      ) {
        render(
          withProviders(
            <DynamicFacets
              facets={{ hand_date: handDate }}
              searchType="graphs"
              keyword=""
              activeTags={[]}
              onKeywordChange={() => {}}
              onKeywordSubmit={() => {}}
              selectedFacets={[]}
              dateParams={dateParams}
              onFacetClick={onFacetClick}
              onClearAllFilters={() => {}}
              baseFacetURL={GRAPHS_URL}
            />
          )
        );
        fireEvent.click(screen.getByRole('button', { name: 'Hand Date' }));
      }

      it('puts the thumbs on the hand date window, not the plain one', () => {
        renderHandDate({
          min_date: '1100',
          max_date: '1150',
          hand_date__min_date: '900',
          hand_date__max_date: '1000',
        });

        expect(
          screen.getAllByRole('slider').map((thumb) => thumb.getAttribute('aria-valuenow'))
        ).toEqual(['900', '1000']);
      });

      it('puts the hand date precision on the panel, not the plain one', () => {
        renderHandDate({
          at_most_or_least: 'at least',
          date_diff: '5',
          hand_date__at_most_or_least: 'at most',
          hand_date__date_diff: '20',
        });

        expect((screen.getByRole('spinbutton') as HTMLInputElement).value).toBe('20');
      });

      it('filters the hand date under its own parameters', () => {
        const onFacetClick = vi.fn();
        renderHandDate({}, onFacetClick);

        fireEvent.change(screen.getByLabelText('Hand Date range (min x max)'), {
          target: { value: '950x1000' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

        expect(onFacetClick).toHaveBeenCalledWith(
          `${GRAPHS_URL}?hand_date__min_date=950&hand_date__max_date=1000`,
          { type: 'mergeDateParams', field: 'hand_date' }
        );
      });

      it('drops the hand date filter on Reset', () => {
        const onFacetClick = vi.fn();
        renderHandDate({ hand_date__min_date: '900', hand_date__max_date: '1000' }, onFacetClick);

        fireEvent.click(screen.getByRole('button', { name: 'Reset' }));

        expect(onFacetClick).toHaveBeenCalledWith(GRAPHS_URL, {
          type: 'mergeDateParams',
          field: 'hand_date',
        });
      });

      it('keeps the hand date filter on Apply while its full range is not known', () => {
        const onFacetClick = vi.fn();
        renderHandDate({ hand_date__min_date: '900', hand_date__max_date: '1000' }, onFacetClick, {
          kind: 'range',
          range: [900, 1000],
          defaultValue: [900, 1000],
        });

        fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

        expect(onFacetClick).toHaveBeenCalledWith(
          `${GRAPHS_URL}?hand_date__min_date=900&hand_date__max_date=1000`,
          { type: 'mergeDateParams', field: 'hand_date' }
        );
      });

      it('drops the hand date filter on Apply with its full range', () => {
        const onFacetClick = vi.fn();
        renderHandDate({ hand_date__min_date: '900', hand_date__max_date: '1000' }, onFacetClick, {
          kind: 'range',
          range: [780, 1200],
          defaultValue: [780, 1200],
          full: true,
        });

        fireEvent.change(screen.getByLabelText('Hand Date range (min x max)'), {
          target: { value: '780x1200' },
        });
        fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

        expect(onFacetClick).toHaveBeenCalledWith(GRAPHS_URL, {
          type: 'mergeDateParams',
          field: 'hand_date',
        });
      });
    });

    describe('while the full range of the tab is not known', () => {
      const resultsRange: FacetData = {
        text_date: { kind: 'range', range: [1150, 1200], defaultValue: [1150, 1200] },
      };

      it('keeps the date filter on Apply with the handles untouched', () => {
        const onFacetClick = vi.fn();
        renderDateFacet({ min_date: '1150', max_date: '1200' }, onFacetClick, resultsRange);

        fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

        expect(onFacetClick).toHaveBeenCalledWith(`${BASE_URL}?min_date=1150&max_date=1200`, {
          type: 'mergeDateParams',
          field: 'date',
        });
      });

      it('still drops the date filter on Reset', () => {
        const onFacetClick = vi.fn();
        renderDateFacet({ min_date: '1150', max_date: '1200' }, onFacetClick, resultsRange);

        fireEvent.click(screen.getByRole('button', { name: 'Reset' }));

        expect(onFacetClick).toHaveBeenCalledWith(BASE_URL, {
          type: 'mergeDateParams',
          field: 'date',
        });
      });
    });

    it('drops the date filter on Apply with the full range of the tab', () => {
      const onFacetClick = vi.fn();
      renderDateFacet({ min_date: '1150', max_date: '1200' }, onFacetClick, {
        text_date: { kind: 'range', range: [1093, 1309], defaultValue: [1093, 1309], full: true },
      });

      fireEvent.change(screen.getByLabelText('Text Date range (min x max)'), {
        target: { value: '1093x1309' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Apply' }));

      expect(onFacetClick).toHaveBeenCalledWith(BASE_URL, {
        type: 'mergeDateParams',
        field: 'date',
      });
    });
  });
});
