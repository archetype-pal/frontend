/** @vitest-environment jsdom */
import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { HandDetail, HandImage, HandManuscript } from '@/types/hand-detail';
import type { SimilarHands } from '@/services/hand-similarity';
import { SiteFeaturesProvider } from '@/contexts/site-features-context';
import { getDefaultConfig } from '@/lib/site-features';
import { HandViewer } from './hand-viewer';

const { addItem, apiFetch, downloadCsv, nav, thumbSize, GRAPHS, ALLOGRAPHS } = vi.hoisted(() => {
  const annotation = {
    type: 'Feature',
    geometry: {
      type: 'Polygon',
      coordinates: [
        [
          [10, 20],
          [30, 20],
          [30, 40],
          [10, 40],
        ],
      ],
    },
  };
  const graph = {
    item_image: 42,
    item_part: 22,
    annotation_type: 'image',
    annotation,
    hand: 5,
    graphcomponent_set: [],
    positions: [],
  };
  return {
    addItem: vi.fn(),
    apiFetch: vi.fn(),
    downloadCsv: vi.fn(),
    nav: { search: 'tab=graphs' },
    thumbSize: vi.fn(),
    GRAPHS: [
      { ...graph, id: 101, allograph: 11 },
      { ...graph, id: 102, allograph: 12 },
    ],
    ALLOGRAPHS: [
      { id: 11, name: 'Insular', character_name: 'a', components: [], positions: [] },
      { id: 12, name: 'Caroline', character_name: 'b', components: [], positions: [] },
    ],
  };
});

const push = vi.hoisted(() => vi.fn());
vi.mock('next/navigation', () => ({
  usePathname: () => '/hands/5',
  useRouter: () => ({ push, replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(nav.search),
}));

vi.mock('@/lib/api-fetch', () => ({ apiFetch }));

function respond(url: string) {
  return { ok: true, json: async () => (url.includes('/graphs/') ? GRAPHS : ALLOGRAPHS) };
}

// Browsers save the file; jsdom has no URL.createObjectURL, so only the hand off is checked.
vi.mock('@/lib/graph-csv', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/graph-csv')>()),
  downloadCsv,
}));

vi.mock('@/hooks/use-iiif-thumbnail', () => ({
  useIiifThumbnail: (infoUrl: string, _coordinates: string, maxSize?: number) => {
    thumbSize(maxSize);
    return { src: infoUrl ? `${infoUrl}#crop` : null, failed: false };
  },
}));

// Whether thumbnails count as near the screen, where they look up their crop.
const view = vi.hoisted(() => ({ near: true }));
vi.mock('@/hooks/use-in-view', () => ({ useInView: () => view.near }));

const collection = vi.hoisted(() => ({
  ids: new Set<number>(),
  removeItem: vi.fn(),
  removeItems: vi.fn(),
}));
const toastMock = vi.hoisted(() => ({ success: vi.fn(), info: vi.fn() }));
vi.mock('sonner', () => ({ toast: toastMock }));
vi.mock('@/contexts/collection-context', () => ({
  useCollection: () => ({
    addItem,
    removeItem: collection.removeItem,
    removeItems: collection.removeItems,
    isInCollection: (id: number) => collection.ids.has(id),
    isHydrated: true,
  }),
}));

vi.mock('@/components/common/backoffice-link', () => ({
  BackofficeLink: () => null,
}));

const HAND = {
  id: 5,
  name: 'Main Hand',
  scribe: null,
  item_part: 22,
  date: null,
  place: null,
  descriptions: [],
} as HandDetail;

const IMAGES: HandImage[] = [
  {
    id: 42,
    iiif_image: 'https://example.test/iiif/face.jp2',
    locus: 'face',
    number_of_annotations: 2,
    item_part: 22,
  },
];

const MANUSCRIPT: HandManuscript = { id: 22, display_label: 'Cotton Ch. 1' };

// A thumbnail's select toggle, named after its graph; never a group's "Select all".
const TOGGLE = /^Select .+ graph \d+$/;

function viewer(images = IMAGES) {
  return (
    <SiteFeaturesProvider initialConfig={getDefaultConfig()}>
      <HandViewer hand={HAND} images={images} scribe={null} manuscript={MANUSCRIPT} />
    </SiteFeaturesProvider>
  );
}

function renderGraphsTab() {
  return render(viewer());
}

describe('HandViewer Graphs tab', () => {
  beforeEach(() => {
    addItem.mockClear();
    collection.ids.clear();
    collection.removeItem.mockClear();
    collection.removeItems.mockClear();
    toastMock.success.mockClear();
    toastMock.info.mockClear();
    downloadCsv.mockClear();
    thumbSize.mockClear();
    window.localStorage.clear();
    nav.search = 'tab=graphs';
    view.near = true;
    apiFetch.mockReset();
    apiFetch.mockImplementation(async (url: string) => respond(url));
  });

  it('links each graph to its place on the image viewer, named by allograph and id', async () => {
    renderGraphsTab();

    const first = await screen.findByRole('link', {
      name: 'a, Insular, graph 101, open in the image viewer',
    });
    const second = screen.getByRole('link', {
      name: 'b, Caroline, graph 102, open in the image viewer',
    });

    expect(first.getAttribute('href')).toBe('/manuscripts/22/images/42?graph=101');
    expect(second.getAttribute('href')).toBe('/manuscripts/22/images/42?graph=102');
  });

  it('labels each allograph group like the image Annotations tab', async () => {
    renderGraphsTab();

    expect(await screen.findByRole('heading', { name: 'a, Insular' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'b, Caroline' })).toBeTruthy();
    expect(apiFetch).toHaveBeenCalledWith('/api/v1/symbols_structure/allographs/?light=1');
  });

  // The fallback label is for the page only: a collected graph or a CSV row keeps no placeholder.
  it.each([
    [
      'fail to load',
      () => ({ ok: false, status: 500, json: async () => ({}) }),
      ['Allograph 11', 'Allograph 12'],
    ],
    [
      'lack its allograph',
      () => ({ ok: true, json: async () => ALLOGRAPHS.slice(1) }),
      ['Allograph 11', 'b, Caroline'],
    ],
  ])(
    'shows a graph under a fallback label, but collects and exports it without an allograph, when the allograph labels %s',
    async (_case, allographsResponse, headings) => {
      apiFetch.mockImplementation(async (url: string) =>
        url.includes('/graphs/') ? respond(url) : allographsResponse()
      );
      renderGraphsTab();

      expect(await screen.findByRole('heading', { name: headings[0] })).toBeTruthy();
      expect(screen.getByRole('heading', { name: headings[1] })).toBeTruthy();

      fireEvent.click(screen.getByRole('button', { name: 'Select Allograph 11 graph 101' }));
      fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));
      fireEvent.click(screen.getByRole('button', { name: 'Add 1 to collection' }));

      expect(addItem).toHaveBeenCalledTimes(1);
      expect(addItem.mock.calls[0][0]).toMatchObject({ id: 101, hand_name: 'Main Hand' });
      expect(addItem.mock.calls[0][0].allograph).toBeUndefined();
      expect(downloadCsv).toHaveBeenCalledWith(
        'hand-5-graphs.csv',
        'id,allograph,hand,described,components,features,positions,image,locus\n' +
          '101,,Main Hand,no,,,,42,face'
      );
    }
  );

  it('shows the load error, not an empty list, when the graphs request fails', async () => {
    apiFetch.mockImplementation(async (url: string) =>
      url.includes('/graphs/') ? { ok: false, status: 500, json: async () => ({}) } : respond(url)
    );
    renderGraphsTab();

    expect(await screen.findByText('Failed to load graphs.')).toBeTruthy();
    expect(screen.queryByText('No graphs associated to this hand.')).toBeNull();
  });

  it('loads the graphs again from the error message', async () => {
    let graphsFail = true;
    apiFetch.mockImplementation(async (url: string) =>
      graphsFail && url.includes('/graphs/')
        ? { ok: false, status: 500, json: async () => ({}) }
        : respond(url)
    );
    renderGraphsTab();
    const retry = await screen.findByRole('button', { name: 'Try again' });

    graphsFail = false;
    fireEvent.click(retry);

    expect(await screen.findAllByRole('button', { name: TOGGLE })).toHaveLength(2);
  });

  it('looks up a thumbnail crop only once it nears the screen', async () => {
    view.near = false;
    const { container, rerender } = renderGraphsTab();
    await screen.findAllByRole('button', { name: TOGGLE });
    expect(container.querySelectorAll('img')).toHaveLength(0);

    view.near = true;
    rerender(viewer());

    expect(container.querySelectorAll('img')).toHaveLength(2);
  });

  it('names each select toggle after its graph, and keeps that name once selected', async () => {
    renderGraphsTab();
    const toggle = await screen.findByRole('button', { name: 'Select a, Insular graph 101' });
    expect(toggle.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(toggle);

    expect(toggle.getAttribute('aria-label')).toBe('Select a, Insular graph 101');
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
  });

  it('names each group checkbox after its allograph', async () => {
    renderGraphsTab();

    expect(
      await screen.findByRole('checkbox', { name: 'Select all a, Insular graphs' })
    ).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Select all b, Caroline graphs' })).toBeTruthy();
  });

  it('shows the selection bar only while something is selected', async () => {
    renderGraphsTab();
    const [firstToggle] = await screen.findAllByRole('button', { name: TOGGLE });
    expect(screen.queryByRole('region', { name: 'Selection' })).toBeNull();

    fireEvent.click(firstToggle);

    const bar = screen.getByRole('region', { name: 'Selection' });
    expect(within(bar).getByText('1 selected')).toBeTruthy();

    fireEvent.click(within(bar).getByRole('button', { name: /lightbox/i }));
    expect(push).toHaveBeenCalledWith(expect.stringMatching(/^\/lightbox\?graphs=\d+$/));
  });

  it('adds only the selected graphs to the collection, as the image Annotations tab does', async () => {
    renderGraphsTab();
    const [firstToggle] = await screen.findAllByRole('button', { name: TOGGLE });

    fireEvent.click(firstToggle);
    expect(
      within(screen.getByRole('region', { name: 'Selection' })).getByText('1 selected')
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Add 1 to collection' }));

    expect(addItem).toHaveBeenCalledTimes(1);
    expect(addItem).toHaveBeenCalledWith({
      id: 101,
      type: 'graph',
      item_part: 22,
      item_image: 42,
      image_iiif: 'https://example.test/iiif/face.jp2',
      coordinates: JSON.stringify(GRAPHS[0].annotation),
      annotation_type: 'image',
      allograph: 'a, Insular',
      hand_name: 'Main Hand',
      shelfmark: 'Cotton Ch. 1',
      locus: 'face',
    });
  });

  it('still shows the graphs after leaving the tab while they load', async () => {
    let release!: () => void;
    const released = new Promise<void>((resolve) => (release = resolve));
    // Like fetch: a request whose signal is aborted fails.
    apiFetch.mockImplementation(
      (url: string, init?: { signal?: AbortSignal }) =>
        new Promise((resolve, reject) => {
          init?.signal?.addEventListener('abort', () =>
            reject(new DOMException('Aborted', 'AbortError'))
          );
          void released.then(() => resolve(respond(url)));
        })
    );

    const { rerender } = renderGraphsTab();
    nav.search = '';
    rerender(viewer());
    nav.search = 'tab=graphs';
    rerender(viewer());
    release();

    expect(await screen.findAllByRole('button', { name: TOGGLE })).toHaveLength(2);
  });

  it('sizes the thumbnails with the S/M/L control of the image Annotations tab', async () => {
    renderGraphsTab();
    await screen.findAllByRole('button', { name: TOGGLE });
    expect(thumbSize).toHaveBeenLastCalledWith(500);

    fireEvent.click(screen.getByRole('radio', { name: 'L' }));

    expect(thumbSize).toHaveBeenLastCalledWith(700);
    expect(window.localStorage.getItem('annotation-gallery-density')).toBe('large');
  });

  it('selects every graph between two clicks when shift is held', async () => {
    const sameAllograph = [101, 103, 104].map((id) => ({ ...GRAPHS[0], id }));
    apiFetch.mockImplementation(async (url: string) => ({
      ok: true,
      json: async () => (url.includes('/graphs/') ? sameAllograph : ALLOGRAPHS),
    }));
    renderGraphsTab();
    const toggles = await screen.findAllByRole('button', { name: TOGGLE });

    fireEvent.click(toggles[0]);
    fireEvent.click(toggles[2], { shiftKey: true });

    expect(
      within(screen.getByRole('region', { name: 'Selection' })).getByText('3 selected')
    ).toBeTruthy();
  });

  it('exports the selected graphs as CSV, with their image and locus', async () => {
    renderGraphsTab();
    const [firstToggle] = await screen.findAllByRole('button', { name: TOGGLE });

    fireEvent.click(firstToggle);
    fireEvent.click(screen.getByRole('button', { name: 'Export CSV' }));

    expect(downloadCsv).toHaveBeenCalledWith(
      'hand-5-graphs.csv',
      'id,allograph,hand,described,components,features,positions,image,locus\n' +
        '101,"a, Insular",Main Hand,no,,,,42,face'
    );
  });

  it('links and crops each graph from its own image', async () => {
    const dorse = {
      ...IMAGES[0],
      id: 43,
      iiif_image: 'https://example.test/iiif/dorse.jp2',
      locus: 'dorse',
    };
    apiFetch.mockImplementation(async (url: string) => ({
      ok: true,
      json: async () =>
        url.includes('/graphs/')
          ? [GRAPHS[0], { ...GRAPHS[0], id: 105, item_image: 43 }]
          : ALLOGRAPHS,
    }));
    render(viewer([...IMAGES, dorse]));

    const face = await screen.findByRole('link', {
      name: 'a, Insular, graph 101, open in the image viewer',
    });
    const back = screen.getByRole('link', {
      name: 'a, Insular, graph 105, open in the image viewer',
    });

    expect(face.getAttribute('href')).toBe('/manuscripts/22/images/42?graph=101');
    expect(back.getAttribute('href')).toBe('/manuscripts/22/images/43?graph=105');
    expect(face.querySelector('img')?.getAttribute('src')).toBe(
      'https://example.test/iiif/face.jp2/info.json#crop'
    );
    expect(back.querySelector('img')?.getAttribute('src')).toBe(
      'https://example.test/iiif/dorse.jp2/info.json#crop'
    );
  });

  it('adds one graph to the collection with its star, and takes it out again', async () => {
    const { rerender } = renderGraphsTab();

    fireEvent.click(
      await screen.findByRole('button', { name: 'Add graph 101 to your collection' })
    );
    expect(addItem).toHaveBeenCalledTimes(1);
    expect(addItem.mock.calls[0][0]).toMatchObject({ id: 101, type: 'graph', locus: 'face' });

    collection.ids.add(101);
    rerender(viewer());
    fireEvent.click(screen.getByRole('button', { name: 'Remove graph 101 from your collection' }));

    expect(collection.removeItem).toHaveBeenCalledWith(101, 'graph');
  });

  it('says when the star adds or removes a graph, and undoes it from the message', async () => {
    const { rerender } = renderGraphsTab();

    fireEvent.click(
      await screen.findByRole('button', { name: 'Add graph 101 to your collection' })
    );
    const [added, addedOptions] = toastMock.success.mock.calls[0];
    expect(added).toBe('Added graph #101 to your collection.');
    addedOptions.action.onClick();
    expect(collection.removeItem).toHaveBeenCalledWith(101, 'graph');

    collection.ids.add(101);
    rerender(viewer());
    fireEvent.click(screen.getByRole('button', { name: 'Remove graph 101 from your collection' }));
    const [removed, removedOptions] = toastMock.success.mock.calls[1];
    expect(removed).toBe('Removed graph #101 from your collection.');
    removedOptions.action.onClick();
    expect(addItem).toHaveBeenLastCalledWith(expect.objectContaining({ id: 101, type: 'graph' }));
  });

  it('says how many graphs the bar added, clears the ticks, and undoes it from the message', async () => {
    collection.ids.add(102);
    renderGraphsTab();

    fireEvent.click(await screen.findByRole('button', { name: 'Select a, Insular graph 101' }));
    fireEvent.click(screen.getByRole('button', { name: 'Select b, Caroline graph 102' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add 2 to collection' }));

    expect(addItem).toHaveBeenCalledTimes(1);
    expect(addItem.mock.calls[0][0]).toMatchObject({ id: 101, type: 'graph' });
    expect(screen.queryByRole('region', { name: 'Selection' })).toBeNull();
    const [message, options] = toastMock.success.mock.calls[0];
    expect(message).toBe('Added 1 graph to your collection (1 already there).');
    options.action.onClick();
    expect(collection.removeItems).toHaveBeenCalledWith([{ id: 101, type: 'graph' }]);
  });

  it('says so when every selected graph is already in the collection', async () => {
    collection.ids.add(101);
    renderGraphsTab();

    fireEvent.click(await screen.findByRole('button', { name: 'Select a, Insular graph 101' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add 1 to collection' }));

    expect(addItem).not.toHaveBeenCalled();
    expect(toastMock.info).toHaveBeenCalledWith('That graph is already in your collection.');
  });
});

describe('HandViewer Information tab', () => {
  beforeEach(() => {
    nav.search = '';
    apiFetch.mockReset();
    apiFetch.mockImplementation(async (url: string) => respond(url));
  });

  it("shows the hand's script", () => {
    render(
      <SiteFeaturesProvider initialConfig={getDefaultConfig()}>
        <HandViewer
          hand={{ ...HAND, script: 'Caroline minuscule' }}
          images={IMAGES}
          scribe={null}
          manuscript={MANUSCRIPT}
        />
      </SiteFeaturesProvider>
    );

    expect(screen.getByText('Script').nextElementSibling?.textContent).toBe('Caroline minuscule');
  });

  it('shows no Script row for a hand without a script', () => {
    render(
      <SiteFeaturesProvider initialConfig={getDefaultConfig()}>
        <HandViewer
          hand={{ ...HAND, script: null }}
          images={IMAGES}
          scribe={null}
          manuscript={MANUSCRIPT}
        />
      </SiteFeaturesProvider>
    );

    expect(screen.getByText('Manuscript')).toBeDefined();
    expect(screen.queryByText('Script')).toBeNull();
  });

  describe('dating', () => {
    const DATED = {
      ...HAND,
      probable_dates: ['s. xii med.', 's. xii ex.'],
      dating_notes: 'Witness list.\nSeal.',
    } as HandDetail;
    const renderDating = (hand: HandDetail, shown: boolean) => {
      const config = getDefaultConfig();
      config.features.handScribeDating = shown;
      return render(
        <SiteFeaturesProvider initialConfig={config}>
          <HandViewer hand={hand} images={IMAGES} scribe={null} manuscript={MANUSCRIPT} />
        </SiteFeaturesProvider>
      );
    };

    it('shows the probable dates and dating notes while the switch is on', () => {
      renderDating(DATED, true);

      expect(screen.getByText('Probable dates').nextElementSibling?.textContent).toBe(
        's. xii med.; s. xii ex.'
      );
      expect(screen.getByText('Dating notes').nextElementSibling?.textContent).toBe(
        'Witness list.\nSeal.'
      );
    });

    it('hides them while the switch is off, even when the hand has them', () => {
      renderDating(DATED, false);

      expect(screen.queryByText('Probable dates')).toBeNull();
      expect(screen.queryByText('Dating notes')).toBeNull();
    });

    it.each([
      ['empty', { probable_dates: [], dating_notes: '  ' }],
      ['left out', {}],
    ])('hides rows that are %s while the switch is on', (_, dating) => {
      renderDating({ ...HAND, ...dating } as HandDetail, true);

      expect(screen.getByText('Manuscript')).toBeDefined();
      expect(screen.queryByText('Probable dates')).toBeNull();
      expect(screen.queryByText('Dating notes')).toBeNull();
    });
  });
});

describe('HandViewer Similar hands tab (AI programme W1.3)', () => {
  const SIMILAR: SimilarHands = {
    hand: 5,
    glyphs: 24,
    minimum_glyphs: 10,
    vectors: 'hog@48px-6cell-9bin-1',
    computed: '2026-11-05T00:00:00Z',
    results: [
      {
        rank: 1,
        similarity: 0.35,
        hand: {
          id: 41,
          name: 'Main Hand',
          item_part: 73,
          item_part_display_label: 'NRS GD55/117',
          scribe: { id: 1, name: 'Barrow, Scribe Ab' },
          date: null,
          place: null,
        },
        letters: [{ allograph: 9, name: 'r', character: 'r', similarity: 0.36, glyphs: [5, 1] }],
      },
    ],
  };

  function renderWith(similarHands: SimilarHands | null) {
    return render(
      <SiteFeaturesProvider initialConfig={getDefaultConfig()}>
        <HandViewer
          hand={HAND}
          images={IMAGES}
          scribe={null}
          manuscript={MANUSCRIPT}
          similarHands={similarHands}
        />
      </SiteFeaturesProvider>
    );
  }

  beforeEach(() => {
    apiFetch.mockReset();
    apiFetch.mockImplementation(async (url: string) => respond(url));
  });

  it('opens on the nearest hands, linked to their pages', () => {
    nav.search = 'tab=similar';

    renderWith(SIMILAR);

    const tab = screen.getByRole('tab', { name: 'Similar hands' });
    expect(tab.getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('link', { name: 'NRS GD55/117' }).getAttribute('href')).toBe(
      '/hands/41'
    );
  });

  it.each([
    ['nothing stored', { ...SIMILAR, results: [], vectors: null, computed: null }],
    ['an API that could not say', null],
  ])('has no such tab with %s, and a link to it opens the information', (_, similarHands) => {
    nav.search = 'tab=similar';

    renderWith(similarHands);

    expect(screen.queryByRole('tab', { name: 'Similar hands' })).toBeNull();
    expect(screen.getByRole('tab', { name: 'Information' }).getAttribute('aria-selected')).toBe(
      'true'
    );
  });
});
