import { describe, expect, it } from 'vitest';

import { SEARCH_RESULT_TYPES } from './search-types';
import { isNumericField, mergedFieldOptions } from './query-builder-fields';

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
