import { describe, expect, it } from 'vitest';
import { formatYears, matchDates, normalizeDateLabel, yearsFromLabel } from './date-years';

const date = (id: number, label: string, min: number, max: number) => ({
  id,
  date: label,
  min_weight: min,
  max_weight: max,
});

describe('yearsFromLabel', () => {
  it.each([
    ['1162 X 9 December 1165', { min: 1162, max: 1165 }],
    ['24 August 1198 × 6 June 1199', { min: 1198, max: 1199 }],
    ['1162x1165', { min: 1162, max: 1165 }],
    ['c. 1150', { min: 1150, max: 1150 }],
    ['975 X 1016', { min: 975, max: 1016 }],
    ['s. xii med.', null],
    ['probably early 13th century', null],
    ['', null],
  ])('reads %j', (label, years) => {
    expect(yearsFromLabel(label)).toEqual(years);
  });
});

describe('formatYears', () => {
  it.each([
    [{ min: 1162, max: 1165 }, '1162–1165'],
    [{ min: 1162, max: 1162 }, '1162'],
    [{ min: 0, max: 0 }, ''],
  ])('shows %j as %j', (years, text) => {
    expect(formatYears(years)).toBe(text);
  });
});

describe('normalizeDateLabel', () => {
  it('ignores case, spacing and the sign between two dates', () => {
    expect(normalizeDateLabel(' 1162  × 1165 ')).toBe(normalizeDateLabel('1162 X 1165'));
    expect(normalizeDateLabel('s.xii med.')).toBe(normalizeDateLabel('s. xii med.'));
  });
});

describe('matchDates', () => {
  const dates = [
    date(1, '1162 X 1189', 1162, 1189),
    date(2, '1161 X 20 September 1164', 1161, 1164),
    date(3, '1162 X 9 December 1165', 1162, 1165),
    date(4, '1166 X 1170', 1166, 1170),
    date(5, 's. xii med.', 1133, 1166),
  ];
  const match = (label: string) => {
    const { overlapping, named } = matchDates(dates, label, yearsFromLabel(label));
    return { overlapping: overlapping.map((d) => d.id), named: named.map((d) => d.id) };
  };

  it('lists the dates whose years overlap, closest first', () => {
    expect(match('1162 x 1165')).toEqual({ overlapping: [3, 2, 1, 5], named: [] });
  });

  it('lists the overlapping dates that hold the typed words before closer ones', () => {
    expect(match('1162')).toEqual({ overlapping: [3, 1, 2, 5], named: [] });
  });

  it('matches the words of a label that names no year', () => {
    expect(match('december')).toEqual({ overlapping: [], named: [3] });
    expect(match('med xii')).toEqual({ overlapping: [], named: [5] });
    expect(match('s.xii med')).toEqual({ overlapping: [], named: [5] });
  });

  it('keeps matching the label while a year is half typed', () => {
    expect(match('116')).toEqual({ overlapping: [], named: [1, 2, 3, 4] });
  });

  it('lists every date when nothing is typed', () => {
    expect(match('').named).toEqual([1, 2, 3, 4, 5]);
  });
});
