import { describe, expect, it } from 'vitest';

import { parseQueryRootFromUrl } from './search-query';
import { SEARCH_RESULT_TYPES } from './search-types';
import { isNumericField, mergedFieldOptions } from './query-builder-fields';

describe('mergedFieldOptions', () => {
  it('lets the query builder filter texts by their approved charter roles', () => {
    expect(mergedFieldOptions('texts')).toEqual(
      expect.arrayContaining(['granters', 'beneficiaries', 'witnesses'])
    );
  });

  // Only the texts index carries them; a clause or a mention document does not.
  it('offers the roles on no other result type', () => {
    for (const type of ['clauses', 'people', 'places', 'manuscripts'] as const) {
      expect(mergedFieldOptions(type)).not.toContain('witnesses');
    }
  });
});

it.each([
  ['scribes', 'date_min'],
  ['images', 'date_max'],
  ['hands', 'manuscript_date_min'],
  ['graphs', 'hand_date_min'],
] as const)('offers %s the years of %s as numbers', (type, field) => {
  expect(mergedFieldOptions(type)).toContain(field);
  expect(isNumericField(type, field)).toBe(true);
});

describe('the date label', () => {
  it.each(SEARCH_RESULT_TYPES)('is not compared as a number on %s', (type) => {
    expect(isNumericField(type, 'date')).toBe(false);
  });
});

describe('a link that still compares the date label', () => {
  const read = (condition: object) => {
    const tree = { t: 'group', op: 'OR', items: [{ t: 'cond', field: 'date', ...condition }] };
    const params = new URLSearchParams({ qb: btoa(JSON.stringify(tree)) });
    return parseQueryRootFromUrl(params).items[0];
  };

  it.each([
    [
      { op: 'gte', value: '1200' },
      { field: 'date_min', op: 'gte', value: '1200' },
    ],
    [
      { op: 'lte', value: '1250' },
      { field: 'date_max', op: 'lte', value: '1250' },
    ],
    [
      { op: 'is', value: '1124' },
      { field: 'date', op: 'is', value: '1124' },
    ],
  ])('reads %o as years', (condition, expected) => {
    expect(read(condition)).toMatchObject(expected);
  });

  it('reads a range as a condition on each end', () => {
    expect(read({ op: 'between', value: '1200', valueTo: '1250' })).toMatchObject({
      t: 'group',
      op: 'AND',
      items: [
        { field: 'date_min', op: 'gte', value: '1200' },
        { field: 'date_max', op: 'lte', value: '1250' },
      ],
    });
  });
});
