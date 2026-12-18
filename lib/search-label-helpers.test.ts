import { describe, expect, it } from 'vitest';

import type { ModelLabelKey } from './model-labels';
import { resolveColumnLabel, resolveFacetTitle } from './search-label-helpers';

const siteLabel = (key: ModelLabelKey) => (key === 'fieldItemDate' ? 'Manuscript Date' : key);

describe('resolveColumnLabel', () => {
  it.each([
    ['manuscripts', 'Text Date'],
    ['images', 'Date'],
    ['graphs', 'Document Date'],
    ['texts', 'MS Date'],
    ['clauses', 'Text Date'],
    ['people', 'Text Date'],
    ['places', 'Text Date'],
  ] as const)("names the %s %s column by the site's item date name", (type, column) => {
    expect(resolveColumnLabel(type, column, siteLabel)).toBe('Manuscript Date');
  });

  it('names the scribes Date column Period', () => {
    expect(resolveColumnLabel('scribes', 'Date', siteLabel)).toBe('Period');
    expect(resolveColumnLabel('scribes', 'Date')).toBe('Period');
  });

  it('keeps the stored name when no labels are given', () => {
    expect(resolveColumnLabel('manuscripts', 'Text Date')).toBe('Text Date');
    expect(resolveColumnLabel('images', 'Date')).toBe('Date');
  });

  it.each([
    ['hands', 'Date', 'Hand Date'],
    ['graphs', 'Hand Date', 'Hand Date'],
    ['images', 'Locus', 'Locus'],
    ['manuscripts', 'Shelfmark', 'Shelfmark'],
  ] as const)('keeps the %s %s column as %s', (type, column, shown) => {
    expect(resolveColumnLabel(type, column, siteLabel)).toBe(shown);
  });
});

describe('resolveFacetTitle', () => {
  it.each(['manuscripts', 'images', 'graphs', 'texts', 'clauses', 'people', 'places'] as const)(
    "names the %s date filter by the site's item date name",
    (type) => {
      expect(resolveFacetTitle('text_date', type, siteLabel)).toBe('Manuscript Date');
    }
  );

  it('keeps the date filters that do not filter by the item date', () => {
    expect(resolveFacetTitle('text_date', 'hands', siteLabel)).toBe('Hand Date');
    expect(resolveFacetTitle('text_date', 'scribes', siteLabel)).toBe('Text Date');
    expect(resolveFacetTitle('hand_date', 'graphs', siteLabel)).toBe('Hand Date');
  });

  it('keeps other filter titles, and the stored name when no labels are given', () => {
    expect(resolveFacetTitle('repository_name', 'manuscripts', siteLabel)).toBe('Repository');
    expect(resolveFacetTitle('text_date', 'manuscripts')).toBe('Text Date');
  });
});
