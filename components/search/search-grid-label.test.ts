import { describe, expect, it } from 'vitest';
import { toGridCard } from './search-grid';
import type { ClauseListItem, GraphListItem, ImageListItem } from '@/types/search';

const baseImage: ImageListItem = {
  id: 1,
  display_label: 'NRS GD55/44',
  repository_name: 'National Records of Scotland',
  repository_city: 'Edinburgh',
  shelfmark: 'GD55/44',
  date: '1150',
  type: 'Charter',
  text: '',
  image_iiif: '',
  locus: 'face',
  number_of_annotations: 0,
  components: [],
};

const baseGraph: GraphListItem = {
  id: 7,
  display_label: 'BL Cotton Ch. xviii.13',
  repository_name: 'British Library',
  repository_city: 'London',
  shelfmark: 'Cotton Ch. xviii.13',
  date: '1160',
  image_iiif: '',
  coordinates: '',
  is_annotated: true,
};

function withFormatted<T>(item: T, formatted: Record<string, string>): T {
  return { ...item, _formatted: formatted };
}

describe('image grid card labels (frontend#69)', () => {
  it('labels cards with repository abbreviation + shelfmark, then locus', () => {
    const card = toGridCard('images', baseImage);
    expect(card?.displayText).toBe('NRS GD55/44, face');
  });

  it('falls back to bare shelfmark for hits indexed without display_label', () => {
    const card = toGridCard('images', { ...baseImage, display_label: undefined });
    expect(card?.displayText).toBe('GD55/44, face');
  });

  it('drops empty segments and falls back to Untitled when nothing is left', () => {
    const noLocus = toGridCard('images', { ...baseImage, locus: '' });
    expect(noLocus?.displayText).toBe('NRS GD55/44');

    const empty = toGridCard('images', {
      ...baseImage,
      display_label: undefined,
      shelfmark: '',
      locus: '',
    });
    expect(empty?.displayText).toBe('Untitled');
  });

  it('composes the Meilisearch highlight variant across segments', () => {
    const card = toGridCard(
      'images',
      withFormatted(baseImage, {
        display_label: 'NRS __hl_start__GD55__hl_end__/44',
        locus: 'face',
      })
    );
    expect(card?.formattedDisplayText).toBe('NRS __hl_start__GD55__hl_end__/44, face');
  });
});

describe('graph grid card labels (frontend#69)', () => {
  it('labels cards with the display_label composite (repo abbreviation included)', () => {
    const card = toGridCard('graphs', baseGraph);
    expect(card?.displayText).toBe('BL Cotton Ch. xviii.13');
  });

  it('falls back to bare shelfmark for hits indexed without display_label', () => {
    const card = toGridCard('graphs', { ...baseGraph, display_label: undefined });
    expect(card?.displayText).toBe('Cotton Ch. xviii.13');
  });

  it('passes the display_label highlight variant through', () => {
    const card = toGridCard(
      'graphs',
      withFormatted(baseGraph, {
        display_label: '__hl_start__BL__hl_end__ Cotton Ch. xviii.13',
        shelfmark: 'Cotton Ch. xviii.13',
      })
    );
    expect(card?.formattedDisplayText).toBe('__hl_start__BL__hl_end__ Cotton Ch. xviii.13');
  });

  it('keeps the shelfmark label untouched and flags recentlyEdited when a graph override exists', () => {
    const formattedItem = withFormatted(baseGraph, {
      display_label: '__hl_start__BL__hl_end__ Cotton Ch. xviii.13',
      shelfmark: 'Cotton Ch. xviii.13',
    });
    const override = {
      id: 7,
      item_image: 1,
      annotation: {
        type: 'Feature' as const,
        geometry: { type: 'Polygon' as const, coordinates: [] },
      },
      allograph: 10,
      allograph_name: 'Caroline a',
      hand: 1,
      graphcomponent_set: [],
      positions: [],
    };
    const card = toGridCard('graphs', formattedItem, { 7: override });
    // The identifying label and its highlight are untouched by the edit — the
    // edit itself is surfaced via the card's tint/badge (recentlyEdited),
    // not by altering the label text.
    expect(card?.displayText).toBe('BL Cotton Ch. xviii.13');
    expect(card?.formattedDisplayText).toBe('__hl_start__BL__hl_end__ Cotton Ch. xviii.13');
    expect(card && 'recentlyEdited' in card && card.recentlyEdited).toBe(true);
  });

  it('does not flag recentlyEdited when no override exists', () => {
    const card = toGridCard('graphs', baseGraph, {});
    expect(card?.displayText).toBe('BL Cotton Ch. xviii.13');
    expect(card && 'recentlyEdited' in card && card.recentlyEdited).toBe(false);
  });
});

const baseClause: ClauseListItem = {
  id: '1576_1',
  item_image: 1576,
  item_part: 227,
  text_type: 'Charter',
  repository_city: 'London',
  repository_name: 'British Library',
  shelfmark: 'Cotton Ch. xviii.13',
  date: '1160',
  date_min: 1160,
  date_max: 1160,
  catalogue_numbers: ['123'],
  locus: 'face',
  type: 'Charter',
  status: 'Published',
  thumbnail_iiif: 'http://localhost:8182/iiif/2/image.jp2/info.json',
  annotation_id: 42,
  annotation_coordinates:
    '{"type":"Feature","geometry":{"type":"Polygon","coordinates":[[[100,200],[300,200],[300,400],[100,400],[100,200]]]}}',
  clause_type: 'disposition',
  content: 'Sciant presentes et futuri...',
};

describe('clause grid card labels and mapping (frontend#74)', () => {
  it('labels cards with clause_type, shelfmark, and locus', () => {
    const card = toGridCard('clauses', baseClause);
    expect(card?.kind).toBe('clause');
    expect(card?.displayText).toBe('disposition, Cotton Ch. xviii.13, face');
    if (card?.kind === 'clause') {
      expect(card.texts.map(({ text }) => text)).toEqual(['Sciant presentes et futuri...']);
      expect(card.detailUrl).toBe('/manuscripts/227/images/1576?graph=42#mode=text&panel=both');
    }
  });

  it('composes highlight formatting for clause fields', () => {
    const card = toGridCard(
      'clauses',
      withFormatted(baseClause, {
        clause_type: '__hl_start__disposition__hl_end__',
        shelfmark: 'Cotton Ch. xviii.13',
        content: '__hl_start__Sciant__hl_end__ presentes et futuri...',
      })
    );
    expect(card?.kind).toBe('clause');
    expect(card?.formattedDisplayText).toBe(
      '__hl_start__disposition__hl_end__, Cotton Ch. xviii.13, face'
    );
    if (card?.kind === 'clause') {
      expect(card.texts[0].formattedText).toBe(
        '__hl_start__Sciant__hl_end__ presentes et futuri...'
      );
    }
  });

  it('shows the texts the site setting names', () => {
    const clause = { ...baseClause, translation: 'Let those present and future know...' };
    const texts = (card: ReturnType<typeof toGridCard>) =>
      card?.kind === 'clause' ? card.texts.map(({ text }) => text) : null;

    expect(texts(toGridCard('clauses', clause))).toEqual([clause.content, clause.translation]);
    expect(texts(toGridCard('clauses', clause, undefined, 'translation'))).toEqual([
      clause.translation,
    ]);
  });
});
