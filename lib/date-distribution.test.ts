import { describe, expect, it } from 'vitest';

import { splitUndated } from './date-distribution';

describe('splitUndated', () => {
  it('takes year 0 out of the years and reports its count', () => {
    expect(splitUndated({ '0': 16, '1095': 2, '1124': 5 })).toEqual({
      dated: { '1095': 2, '1124': 5 },
      undatedCount: 16,
    });
  });

  it('reports no undated records when the facet has none, or is missing', () => {
    expect(splitUndated({ '1095': 2 })).toEqual({ dated: { '1095': 2 }, undatedCount: 0 });
    expect(splitUndated(undefined)).toEqual({ dated: {}, undatedCount: 0 });
  });
});
