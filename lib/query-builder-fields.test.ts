import { describe, expect, it } from 'vitest';

import { isNumericField, mergedFieldOptions } from './query-builder-fields';

describe('scribe date fields', () => {
  it.each(['date_min', 'date_max'])('offers %s as a number on scribes', (field) => {
    expect(mergedFieldOptions('scribes')).toContain(field);
    expect(isNumericField('scribes', field)).toBe(true);
  });
});
