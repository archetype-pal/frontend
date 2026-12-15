import { describe, expect, it } from 'vitest';

import { splitYearZero } from './date-distribution';

describe('splitYearZero', () => {
  it('takes year 0 out of the years and reports its count', () => {
    expect(splitYearZero({ '0': 16, '1095': 2, '1124': 5 })).toEqual({
      years: { '1095': 2, '1124': 5 },
      noYearCount: 16,
    });
  });

  it('reports no such records when the facet has none, or is missing', () => {
    expect(splitYearZero({ '1095': 2 })).toEqual({ years: { '1095': 2 }, noYearCount: 0 });
    expect(splitYearZero(undefined)).toEqual({ years: {}, noYearCount: 0 });
  });
});
