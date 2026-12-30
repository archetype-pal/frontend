/** @vitest-environment jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Manuscript, ManuscriptImage } from '@/types/manuscript';
import type { HandType } from '@/types/hands';
import { SiteFeaturesProvider } from '@/contexts/site-features-context';
import { backofficeUrlFor } from '@/lib/backoffice-urls';
import { getDefaultConfig } from '@/lib/site-features';
import { renderWithQueryClient } from '@/test/render';
import { ManuscriptViewer } from './manuscript-viewer';

// The viewer only needs these for chrome around the section under test.
vi.mock('@/contexts/model-labels-context', () => import('@/test/mocks/model-labels-context'));

vi.mock('@/components/common/backoffice-link', () => ({
  BackofficeLink: ({
    id,
    historicalItemId,
  }: {
    id: string | number;
    historicalItemId?: number;
  }) => <a href={backofficeUrlFor('item-part', id, historicalItemId)}>Backoffice</a>,
}));

const MANUSCRIPT = {
  id: 7,
  display_label: 'NRS GD 55/1',
  historical_item: {
    id: 3,
    type: 'Charter',
    format: 'Single sheet',
    date: 1150,
    date_display: '1150 × 1152',
    catalogue_numbers: [],
    descriptions: [],
  },
  current_item: {
    shelfmark: 'GD 55/1',
    repository: {
      name: 'National Records of Scotland',
      label: 'NRS',
      place: 'Edinburgh',
      url: '',
    },
  },
  msdesc_areas: [
    {
      area: 'history',
      content: '<history><provenance><p>Kelso Abbey.</p></provenance></history>',
    },
  ],
} as Manuscript;

function renderViewer(
  msDescEnabled: boolean,
  hands: HandType[] = [],
  manuscript: Manuscript = MANUSCRIPT,
  images: ManuscriptImage[] = []
) {
  return renderWithQueryClient(
    <SiteFeaturesProvider initialConfig={getDefaultConfig()}>
      <ManuscriptViewer
        manuscript={manuscript}
        images={images}
        hands={hands}
        msDescEnabled={msDescEnabled}
      />
    </SiteFeaturesProvider>
  );
}

describe('ManuscriptViewer backoffice link', () => {
  it('opens the historical item on this part', () => {
    const { getByRole } = renderViewer(false);
    expect(getByRole('link', { name: 'Backoffice' }).getAttribute('href')).toBe(
      '/backoffice/manuscripts/3?tab=parts&part=7'
    );
  });
});

describe('ManuscriptViewer — link to a section', () => {
  const scrollIntoView = vi.fn();
  beforeEach(() => {
    Element.prototype.scrollIntoView = scrollIntoView.mockReset();
    window.location.hash = '#record';
  });
  afterEach(() => {
    window.location.hash = '';
    vi.unstubAllGlobals();
  });

  it('opens there', () => {
    renderViewer(false);
    expect(scrollIntoView.mock.contexts[0]).toHaveProperty('id', 'record');
  });

  it('stays at the top on a reload there', () => {
    vi.stubGlobal('performance', { getEntriesByType: () => [{ type: 'reload' }] });
    renderViewer(false);
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it('leaves a reader further down where they were', () => {
    vi.stubGlobal('scrollY', 900);
    renderViewer(false);
    expect(scrollIntoView).not.toHaveBeenCalled();
  });
});

describe('ManuscriptViewer — Hands section', () => {
  const HANDS = [
    { id: 141, name: 'Main Hand', date: null, place: '' },
    { id: 142, name: 'Second Hand', date: '1150', place: 'Kelso' },
  ] as HandType[];

  it('lists each hand with a link to its page and advertises the anchor', () => {
    const { container } = renderViewer(false, HANDS);
    const section = container.querySelector('section#hands');
    expect(section).not.toBeNull();
    expect(section?.querySelector('a[href="/hands/141"]')?.textContent).toContain('Main Hand');
    expect(section?.querySelector('a[href="/hands/142"]')?.textContent).toContain('Second Hand');
    expect(container.querySelector('a[href="#hands"]')).not.toBeNull();
  });

  it('renders no Hands section when the manuscript has no hands', () => {
    const { container } = renderViewer(false, []);
    expect(container.querySelector('section#hands')).toBeNull();
    expect(container.querySelector('a[href="#hands"]')).toBeNull();
  });
});

describe('ManuscriptViewer — catalogue descriptions', () => {
  it('renders legacy HTML descriptions as HTML instead of escaped text', () => {
    const manuscript = {
      ...MANUSCRIPT,
      historical_item: {
        ...MANUSCRIPT.historical_item,
        descriptions: [
          {
            source: {
              name: 'Melrose catalogue',
              label: '',
              location: '',
              url: '',
            },
            content: '<p><b>Melrose, Liber Sancte Marie</b>, no. 175.</p><script>alert(1)</script>',
          },
        ],
      },
    } as Manuscript;

    const { container } = renderViewer(false, [], manuscript);
    const section = container.querySelector('section#description');

    expect(section).not.toBeNull();
    expect(section?.querySelector('b')?.textContent).toBe('Melrose, Liber Sancte Marie');
    expect(section?.textContent).toContain('Melrose, Liber Sancte Marie, no. 175.');
    expect(section?.textContent).not.toContain('<b>');
    expect(section?.innerHTML).not.toContain('<script');
  });
});

describe('ManuscriptViewer — manuscriptDescriptions feature gate', () => {
  it('renders the msDesc section and its on-this-page anchor when the flag is on', () => {
    const { container } = renderViewer(true);
    expect(container.querySelector('section#msdesc')).not.toBeNull();
    expect(container.querySelector('a[href="#msdesc"]')).not.toBeNull();
    expect(container.textContent).toContain('Kelso Abbey.');
  });

  it('removes BOTH the section and its nav entry when the flag is off', () => {
    const { container } = renderViewer(false);
    expect(container.querySelector('section#msdesc')).toBeNull();
    expect(container.querySelector('a[href="#msdesc"]')).toBeNull();
  });

  it('leaks no description markup at all when the flag is off', () => {
    // Server-rendered page: hidden-but-present markup would still be in
    // view-source. The content must simply not be produced.
    const { container } = renderViewer(false);
    expect(container.textContent).not.toContain('Kelso Abbey.');
    expect(container.innerHTML).not.toContain('msdesc');
  });

  it('leaves the rest of the page alone when the flag is off', () => {
    const { container } = renderViewer(false);
    expect(container.querySelector('section#record')).not.toBeNull();
    expect(container.textContent).toContain('NRS GD 55/1');
  });
});

describe('ManuscriptViewer — origins', () => {
  it('lists the origins and marks the doubtful ones', () => {
    const manuscript = {
      ...MANUSCRIPT,
      historical_item: {
        ...MANUSCRIPT.historical_item,
        origins: [
          { place: 'Exeter', dubitable: false },
          { place: 'Canterbury', dubitable: true },
        ],
      },
    } as Manuscript;

    const { container } = renderViewer(false, [], manuscript);
    const term = Array.from(container.querySelectorAll('dt')).find(
      (dt) => dt.textContent === 'Origin'
    );

    expect(term?.nextElementSibling?.textContent).toBe('Exeter, Canterbury (?)');
  });
});

describe('ManuscriptViewer — dating', () => {
  const row = (container: HTMLElement, term: string) =>
    Array.from(container.querySelectorAll('dt')).find((dt) => dt.textContent === term)
      ?.nextElementSibling?.textContent ?? null;
  const withDating = (dating: Partial<Manuscript['historical_item']>) =>
    ({
      ...MANUSCRIPT,
      historical_item: { ...MANUSCRIPT.historical_item, ...dating },
    }) as Manuscript;

  it('lists the probable dates', () => {
    const manuscript = withDating({ probable_dates: ['1150 × 1152', 's. xii med.'] });

    const { container } = renderViewer(false, [], manuscript);

    expect(row(container, 'Probable dates')).toBe('1150 × 1152; s. xii med.');
  });

  it('shows no probable dates row when there are none', () => {
    const { container } = renderViewer(false, [], withDating({ probable_dates: [] }));

    expect(row(container, 'Probable dates')).toBeNull();
  });

  it.each([
    ['hides the old probable date once a listed date holds it', ' S. XII  Med. ', null],
    ['shows the old probable date while no listed date holds it', 'c. 1150', 'c. 1150'],
  ])('%s', (_, probable_text_date, shown) => {
    const manuscript = withDating({ probable_dates: ['s. xii med.'], probable_text_date });

    const { container } = renderViewer(false, [], manuscript);

    expect(row(container, 'Probable date')).toBe(shown);
  });

  it('names the old probable date row in the site language', async () => {
    const intl = await import('next-intl');
    const fr = (await import('@/messages/fr.json')).default;
    const french = vi.spyOn(intl, 'useTranslations').mockImplementation(((namespace?: string) =>
      intl.createTranslator({
        locale: 'fr',
        messages: fr,
        namespace: namespace as never,
        onError: () => {},
      })) as typeof intl.useTranslations);
    const manuscript = withDating({
      probable_dates: ['s. xii med.'],
      probable_text_date: 'c. 1150',
    });

    try {
      const { container } = renderViewer(false, [], manuscript);

      expect(row(container, 'Date probable')).toBe('c. 1150');
    } finally {
      french.mockRestore();
    }
  });
});

describe('ManuscriptViewer — Contents', () => {
  const CONTENTS = [
    {
      id: 1,
      locus: 'fols 1r-20v',
      copy_date: null,
      text: { id: 30, name: 'Gospel of Mark', date: 's. xii' },
    },
    {
      id: 2,
      locus: 'fol. 21r',
      copy_date: '1150',
      text: { id: 31, name: 'Psalter', date: null },
    },
  ];

  const IMAGE = {
    id: 40,
    text: '',
    iiif_image: '',
    thumbnail: '',
    locus: 'fol. 1r',
    number_of_annotations: 0,
    texts: [],
  } as ManuscriptImage;

  it('lists the texts of the part in a table with labelled columns', () => {
    const { container } = renderViewer(false, [], { ...MANUSCRIPT, texts: CONTENTS });
    const section = container.querySelector('section#contents');

    expect(section?.querySelector('h2')?.textContent).toBe('Contents');
    expect(
      Array.from(section?.querySelectorAll('thead th[scope="col"]') ?? []).map(
        (th) => th.textContent
      )
    ).toEqual(['Locus', 'Text', 'Text date', 'Copy date']);
    const rows = Array.from(section?.querySelectorAll('tbody tr') ?? []).map((row) =>
      Array.from(row.querySelectorAll('td')).map((td) => td.textContent)
    );
    expect(rows).toEqual([
      ['fols 1r-20v', 'Gospel of Mark', 's. xii', ''],
      ['fol. 21r', 'Psalter', '', '1150'],
    ]);
    expect(container.querySelector('a[href="#contents"]')).not.toBeNull();
  });

  it('shows the probable dates and dating notes of a text when it has some', () => {
    const texts = [
      {
        ...CONTENTS[0],
        text: {
          ...CONTENTS[0].text,
          probable_dates: ['1150', 's. xii ex.'],
          dating_notes: 'Script of the 1150s.',
        },
      },
      CONTENTS[1],
    ];
    const { container } = renderViewer(false, [], { ...MANUSCRIPT, texts });
    const rows = Array.from(container.querySelectorAll('section#contents tbody tr'));

    expect(rows[0].textContent).toContain('Probable dates: 1150; s. xii ex.');
    expect(rows[0].textContent).toContain('Dating notes: Script of the 1150s.');
    expect(rows[1].textContent).not.toContain('Probable dates');
    expect(rows[1].textContent).not.toContain('Dating notes');
  });

  it('places the section and its link on the page before the images', () => {
    const { container } = renderViewer(false, [], { ...MANUSCRIPT, texts: CONTENTS }, [IMAGE]);
    const contents = container.querySelector('section#contents');
    const images = container.querySelector('section#images');

    expect(contents).not.toBeNull();
    expect(images).not.toBeNull();
    expect(
      (contents as Element).compareDocumentPosition(images as Element) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    const anchors = Array.from(container.querySelectorAll('nav a[href^="#"]')).map((a) =>
      a.getAttribute('href')
    );
    expect(anchors.indexOf('#contents')).toBeGreaterThan(-1);
    expect(anchors.indexOf('#contents')).toBe(anchors.indexOf('#images') - 1);
  });

  it('renders no Contents section when the part has no texts', () => {
    const { container } = renderViewer(false);

    expect(container.querySelector('section#contents')).toBeNull();
    expect(container.querySelector('a[href="#contents"]')).toBeNull();
  });
});
