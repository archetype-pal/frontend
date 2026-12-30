import { describe, expect, it } from 'vitest';

import { showsOldProbableDate } from './probable-dates';

describe('showsOldProbableDate', () => {
  it.each([[''], ['   '], [null], [undefined]])('hides an empty text (%j)', (text) => {
    expect(showsOldProbableDate(text, [])).toBe(false);
  });

  it('hides a text a listed date already holds, ignoring case and spacing', () => {
    expect(showsOldProbableDate('  S. XII   med. ', ['1150', 's. xii med.'])).toBe(false);
  });

  it('shows a text no listed date holds', () => {
    expect(showsOldProbableDate('Probably early 13th century', ['s. xiii in.'])).toBe(true);
    expect(showsOldProbableDate('c. 1200', [])).toBe(true);
  });
});
