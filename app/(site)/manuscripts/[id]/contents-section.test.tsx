/** @vitest-environment jsdom */
import { describe, expect, it, vi } from 'vitest';

import de from '@/messages/de.json';
import fr from '@/messages/fr.json';
import { renderWithQueryClient } from '@/test/render';
import type { ManuscriptContentsEntry } from '@/types/manuscript';
import { ContentsSection, CONTENTS_SECTION_ID } from './contents-section';

function entry(
  id: number,
  fields: {
    locus?: string;
    copy_date?: string | null;
    name?: string;
    date?: string | null;
    probable_dates?: string[];
    dating_notes?: string;
  } = {}
): ManuscriptContentsEntry {
  return {
    id,
    locus: fields.locus ?? '',
    copy_date: fields.copy_date ?? null,
    text: {
      id: 100 + id,
      name: fields.name ?? `Text ${id}`,
      date: fields.date ?? null,
      probable_dates: fields.probable_dates,
      dating_notes: fields.dating_notes,
    },
  };
}

function renderSection(entries: ManuscriptContentsEntry[]) {
  return renderWithQueryClient(<ContentsSection entries={entries} />);
}

/** The header texts, left to right. */
function headers(container: HTMLElement): string[] {
  return Array.from(container.querySelectorAll('thead th')).map((th) => th.textContent ?? '');
}

/** Each body row as its cell texts, left to right. */
function rows(container: HTMLElement): string[][] {
  return Array.from(container.querySelectorAll('tbody tr')).map((tr) =>
    Array.from(tr.querySelectorAll('td')).map((td) => td.textContent ?? '')
  );
}

/** The cell texts under the header `name`, top to bottom. */
function column(container: HTMLElement, name: string): string[] {
  const index = headers(container).indexOf(name);
  expect(index, `no "${name}" column`).toBeGreaterThan(-1);
  return rows(container).map((cells) => cells[index]);
}

/** Every body row has exactly one cell per header. */
function expectAligned(container: HTMLElement) {
  const width = headers(container).length;
  for (const cells of rows(container)) expect(cells).toHaveLength(width);
}

/** Render with `useTranslations` backed by another locale's catalogue. */
async function withLocale(
  locale: 'fr' | 'de',
  messages: typeof fr | typeof de,
  run: () => void
): Promise<void> {
  const intl = await import('next-intl');
  const spy = vi.spyOn(intl, 'useTranslations').mockImplementation(((namespace?: string) =>
    intl.createTranslator({
      locale,
      messages,
      namespace: namespace as never,
      onError: () => {},
    })) as typeof intl.useTranslations);
  try {
    run();
  } finally {
    spy.mockRestore();
  }
}

const FULL = [
  entry(1, {
    locus: 'face',
    name: 'charter S. 387',
    date: '670 for 924×939',
    copy_date: 'Saec. xi',
  }),
  entry(2, { locus: 'dorse', name: 'charter S. 388', date: '1053×1061', copy_date: 'Saec. xii' }),
];

describe('ContentsSection', () => {
  it('renders a table with a labelled column for each field, each value under its header', () => {
    const { container, getByRole, getAllByRole } = renderSection(FULL);

    const section = container.querySelector(`section#${CONTENTS_SECTION_ID}`);
    expect(section).not.toBeNull();
    expect(getByRole('heading', { level: 2 }).textContent).toBe('Contents');
    expect(section?.querySelector('ul')).toBeNull();
    expect(getByRole('table')).not.toBeNull();

    const columnHeaders = getAllByRole('columnheader');
    expect(columnHeaders.map((th) => th.textContent)).toEqual([
      'Locus',
      'Text',
      'Text date',
      'Copy date',
    ]);
    for (const th of columnHeaders) {
      expect(th.tagName).toBe('TH');
      expect(th.getAttribute('scope')).toBe('col');
      expect(th.closest('thead')).not.toBeNull();
    }

    expect(rows(container)).toEqual([
      ['face', 'charter S. 387', '670 for 924×939', 'Saec. xi'],
      ['dorse', 'charter S. 388', '1053×1061', 'Saec. xii'],
    ]);
  });

  it('no longer prefixes the copy date with an inline label', () => {
    const { container } = renderSection(FULL);

    expect(container.querySelector('tbody')?.textContent).not.toContain('Copy date');
  });

  it.each([
    ['empty', ''],
    ['whitespace-only', '   '],
  ])('omits the Locus column when every locus is %s', (_, locus) => {
    const { container } = renderSection([
      entry(1, { locus, date: '1037', copy_date: 'Saec. xi' }),
      entry(2, { locus: '', date: '1042', copy_date: 'Saec. xi' }),
    ]);

    expect(headers(container)).toEqual(['Text', 'Text date', 'Copy date']);
    expect(rows(container)).toEqual([
      ['Text 1', '1037', 'Saec. xi'],
      ['Text 2', '1042', 'Saec. xi'],
    ]);
  });

  it.each([
    ['null', null],
    ['empty', ''],
    ['whitespace-only', ' \n '],
  ])('omits the Text date column when every text date is %s', (_, date) => {
    const { container } = renderSection([
      entry(1, { locus: 'f. 178v', date, copy_date: 'Saec. x' }),
      entry(2, { locus: 'f. 179r', date: null, copy_date: 'Saec. x' }),
    ]);

    expect(headers(container)).toEqual(['Locus', 'Text', 'Copy date']);
    expect(column(container, 'Copy date')).toEqual(['Saec. x', 'Saec. x']);
  });

  it.each([
    ['null', null],
    ['empty', ''],
    ['whitespace-only', '  '],
  ])('omits the Copy date column when every copy date is %s', (_, copy_date) => {
    const { container } = renderSection([
      entry(1, { locus: 'face', date: '1033×1038', copy_date }),
      entry(2, { locus: 'dorse', date: '1040', copy_date: null }),
    ]);

    expect(headers(container)).toEqual(['Locus', 'Text', 'Text date']);
    expect(column(container, 'Text date')).toEqual(['1033×1038', '1040']);
  });

  it('keeps the Text column on its own when no row has a locus or a date', () => {
    const { container } = renderSection([
      entry(1, { name: 'charter S. 981' }),
      entry(2, { name: 'charter S. 982', locus: ' ', date: '', copy_date: null }),
    ]);

    expect(headers(container)).toEqual(['Text']);
    expect(rows(container)).toEqual([['charter S. 981'], ['charter S. 982']]);
  });

  it('shows a column when only some rows have a value, with empty cells in the others', () => {
    const { container } = renderSection([
      entry(1, {
        locus: 'f. 5v',
        name: 'charter S. 1090',
        date: '1053×1061',
        copy_date: 'Saec. xi',
      }),
      entry(2, { locus: 'f. 6r', name: 'charter S. 1222', date: '? 1036', copy_date: 'Saec. xi' }),
      entry(3, { locus: '', name: 'charter S. 914', date: '1006 for 1001', copy_date: null }),
    ]);

    expect(headers(container)).toEqual(['Locus', 'Text', 'Text date', 'Copy date']);
    expectAligned(container);
    expect(column(container, 'Locus')).toEqual(['f. 5v', 'f. 6r', '']);
    expect(column(container, 'Text')).toEqual([
      'charter S. 1090',
      'charter S. 1222',
      'charter S. 914',
    ]);
    expect(column(container, 'Text date')).toEqual(['1053×1061', '? 1036', '1006 for 1001']);
    expect(column(container, 'Copy date')).toEqual(['Saec. xi', 'Saec. xi', '']);
  });

  it('leaves a whitespace-only value out of a shown column instead of echoing it', () => {
    const { container } = renderSection([
      entry(1, { locus: 'face', date: '1037', copy_date: 'Saec. xi' }),
      entry(2, { locus: '   ', date: '  ', copy_date: '\t' }),
    ]);

    const cells = Array.from(container.querySelectorAll('tbody tr:nth-child(2) td'));
    expect(cells).toHaveLength(4);
    expect(cells[0].innerHTML).toBe('');
    expect(cells[2].innerHTML).toBe('');
    expect(cells[3].innerHTML).toBe('');
  });

  it('lists the probable dates and dating notes under the text name, inside the Text cell', () => {
    const { container } = renderSection([
      entry(1, {
        locus: 'f. 178v',
        name: 'charter S. 1602',
        copy_date: 'Saec. x',
        probable_dates: ['1150', 's. xii ex.'],
        dating_notes: 'Date in v2: Unknown\nScript of the 1150s.',
      }),
      entry(2, { locus: 'f. 179r', name: 'charter S. 1603', copy_date: 'Saec. x' }),
    ]);

    expect(headers(container)).toEqual(['Locus', 'Text', 'Copy date']);
    expectAligned(container);
    const [first, second] = column(container, 'Text');
    expect(first).toContain('charter S. 1602');
    expect(first).toContain('Probable dates: 1150; s. xii ex.');
    expect(first).toContain('Dating notes: Date in v2: Unknown\nScript of the 1150s.');
    expect(second).toBe('charter S. 1603');
    expect(column(container, 'Copy date')).toEqual(['Saec. x', 'Saec. x']);
  });

  it('shows no probable dates or dating notes line when they are absent or blank', () => {
    const { container } = renderSection([
      entry(1, { name: 'charter S. 1', probable_dates: [], dating_notes: '' }),
      entry(2, { name: 'charter S. 2', probable_dates: ['  '], dating_notes: '  \n ' }),
    ]);

    expect(column(container, 'Text')).toEqual(['charter S. 1', 'charter S. 2']);
    expect(container.textContent).not.toContain('Probable dates');
    expect(container.textContent).not.toContain('Dating notes');
  });

  it.each([
    ['fr', fr, ['Locus', 'Texte', 'Date du texte', 'Date de la copie'], 'Contenu'],
    ['de', de, ['Fundstelle', 'Text', 'Datum des Textes', 'Datum der Abschrift'], 'Inhalt'],
  ] as const)(
    'labels the columns in the site language (%s)',
    async (locale, messages, expected, title) => {
      await withLocale(locale, messages, () => {
        const { container, getByRole } = renderSection(FULL);

        expect(getByRole('heading', { level: 2 }).textContent).toBe(title);
        expect(headers(container)).toEqual(expected);
      });
    }
  );

  it('renders nothing at all when the part has no texts', () => {
    const { container } = renderSection([]);

    expect(container.innerHTML).toBe('');
  });
});
