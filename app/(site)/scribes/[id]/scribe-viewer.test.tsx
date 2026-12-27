/** @vitest-environment jsdom */
import { render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ScribeSimilarHands } from '@/services/hand-similarity';
import { SiteFeaturesProvider } from '@/contexts/site-features-context';
import { getDefaultConfig } from '@/lib/site-features';
import type { ScribeDetail } from '@/types/scribe-detail';
import { ScribeViewer } from './scribe-viewer';

const nav = vi.hoisted(() => ({ search: '' }));

vi.mock('next/navigation', () => ({
  usePathname: () => '/scribes/1',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(nav.search),
}));

vi.mock('@/components/common/backoffice-link', () => ({
  BackofficeLink: () => null,
}));

const SCRIBE: ScribeDetail = { id: 1, name: 'Barrow, Scribe Ab', idiographs: [] };

const SIMILAR: ScribeSimilarHands = {
  scribe: 1,
  minimum_glyphs: 10,
  vectors: 'hog@48px-6cell-9bin-1',
  computed: '2026-11-05T00:00:00Z',
  hands: [
    {
      id: 40,
      name: 'Main Hand',
      item_part: 72,
      item_part_display_label: 'NRS GD55/53',
      compared: true,
      siblings: [],
    },
  ],
  results: [
    {
      hand: {
        id: 53,
        name: 'Main Hand',
        item_part: 90,
        item_part_display_label: 'NLS Adv. MS 15.1.18, no. 71',
        scribe: null,
        date: null,
        place: null,
      },
      similarity: 0.27,
      near: [{ hand: 40, rank: 3, similarity: 0.27 }],
    },
  ],
};

function renderWith(similarHands: ScribeSimilarHands | null) {
  return render(
    <SiteFeaturesProvider initialConfig={getDefaultConfig()}>
      <ScribeViewer scribe={SCRIBE} hands={[]} similarHands={similarHands} />
    </SiteFeaturesProvider>
  );
}

describe('ScribeViewer Similar hands tab (AI programme W1.3)', () => {
  it('opens on the hands near the scribe’s, linked to their pages', () => {
    nav.search = 'tab=similar';

    renderWith(SIMILAR);

    const tab = screen.getByRole('tab', { name: 'Similar hands' });
    expect(tab.getAttribute('aria-selected')).toBe('true');
    expect(
      screen.getByRole('link', { name: 'NLS Adv. MS 15.1.18, no. 71' }).getAttribute('href')
    ).toBe('/hands/53');
  });

  it.each([
    ['no matches', { ...SIMILAR, results: [], vectors: null, computed: null }],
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

describe('ScribeViewer Hands tab', () => {
  beforeEach(() => {
    nav.search = 'tab=hands';
  });

  it("shows each hand's script, and a dash for a hand without one", () => {
    nav.search = 'tab=hands';

    render(
      <SiteFeaturesProvider initialConfig={getDefaultConfig()}>
        <ScribeViewer
          scribe={{ id: 1, name: 'Scribe' }}
          hands={[
            { id: 2, name: 'Main Hand (Latin)', item_part: 7, script: 'Caroline minuscule' },
            { id: 3, name: 'Main Hand', item_part: 7, script: null },
          ]}
        />
      </SiteFeaturesProvider>
    );

    const column = screen
      .getAllByRole('columnheader')
      .map((header) => header.textContent)
      .indexOf('Script');
    const scripts = screen
      .getAllByRole('row')
      .slice(1)
      .map((row) => within(row).getAllByRole('cell')[column]?.textContent);

    expect(scripts).toEqual(['Caroline minuscule', '—']);
  });
});

describe('ScribeViewer dating', () => {
  const DATED: ScribeDetail = {
    id: 1,
    name: 'Scribe',
    period: 's. xii',
    probable_dates: ['s. xii med.', 's. xii ex.'],
    dating_notes: 'Charter evidence.',
  };
  const renderDating = (scribe: ScribeDetail, shown: boolean) => {
    const config = getDefaultConfig();
    config.features.handScribeDating = shown;
    return render(
      <SiteFeaturesProvider initialConfig={config}>
        <ScribeViewer scribe={scribe} hands={[]} />
      </SiteFeaturesProvider>
    );
  };

  beforeEach(() => {
    nav.search = '';
  });

  it('shows the probable dates and dating notes while the switch is on', () => {
    renderDating(DATED, true);

    expect(screen.getByText('Probable dates').nextElementSibling?.textContent).toBe(
      's. xii med.; s. xii ex.'
    );
    expect(screen.getByText('Dating notes').nextElementSibling?.textContent).toBe(
      'Charter evidence.'
    );
  });

  it('hides them while the switch is off, even when the scribe has them', () => {
    renderDating(DATED, false);

    expect(screen.getByText('s. xii')).toBeDefined();
    expect(screen.queryByText('Probable dates')).toBeNull();
    expect(screen.queryByText('Dating notes')).toBeNull();
  });

  it.each([
    ['empty', { probable_dates: [], dating_notes: '' }],
    ['left out', {}],
  ])('hides rows that are %s while the switch is on', (_, dating) => {
    renderDating({ id: 1, name: 'Scribe', period: 's. xii', ...dating }, true);

    expect(screen.getByText('s. xii')).toBeDefined();
    expect(screen.queryByText('Probable dates')).toBeNull();
    expect(screen.queryByText('Dating notes')).toBeNull();
  });
});

describe('ScribeViewer Idiographs tab', () => {
  it('names the character with the allograph, once when they match, in label order', () => {
    nav.search = 'tab=idiographs';
    render(
      <SiteFeaturesProvider initialConfig={getDefaultConfig()}>
        <ScribeViewer
          scribe={{
            id: 1,
            name: 'Scribe',
            idiographs: [
              { id: 58, name: '2-shaped', character: 'r' },
              { id: 16, name: 'b', character: 'b' },
              { id: 40, name: 'r', character: 'r' },
            ],
          }}
          hands={[]}
        />
      </SiteFeaturesProvider>
    );

    const labels = screen.getAllByText(/^(b|r|r, 2-shaped)$/).map((node) => node.textContent);
    expect(labels).toEqual(['b', 'r', 'r, 2-shaped']);
  });

  it('is not there without idiographs, and its address opens the first tab', () => {
    nav.search = 'tab=idiographs';
    render(
      <SiteFeaturesProvider initialConfig={getDefaultConfig()}>
        <ScribeViewer scribe={{ id: 1, name: 'Scribe', idiographs: [] }} hands={[]} />
      </SiteFeaturesProvider>
    );

    expect(screen.queryByRole('tab', { name: /Idiographs/ })).toBeNull();
    expect(screen.getByRole('tab', { selected: true }).textContent).toBe('Information');
  });
});
