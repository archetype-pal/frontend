import type { BackofficeDate } from '@/types/backoffice';

export interface YearRange {
  min: number;
  max: number;
}

/** The first and last year a label names ("1162 X 9 December 1165"), or null for one like "s. xii med.". */
export function yearsFromLabel(label: string): YearRange | null {
  const years = (label.match(/(?<!\d)\d{3,4}(?!\d)/g) ?? []).map(Number);
  return years.length > 0 ? { min: Math.min(...years), max: Math.max(...years) } : null;
}

/** "1162–1165", or "1162" for a single year; empty for a date saved without years (0 to 0). */
export function formatYears({ min, max }: YearRange): string {
  if (min === 0 && max === 0) return '';
  return min === max ? String(min) : `${min}–${max}`;
}

/** Labels compared regardless of case, spacing and the sign between two dates (x, X or ×). */
export function normalizeDateLabel(label: string): string {
  return label.trim().toLowerCase().replaceAll('×', 'x').replace(/\s+/g, ' ');
}

/**
 * The dates worth reusing for `label`: those overlapping `years`, closest
 * first, and those whose own label holds every word typed.
 */
export function matchDates(dates: BackofficeDate[], label: string, years: YearRange | null) {
  const words = normalizeDateLabel(label).split(' ');
  const distance = (d: BackofficeDate) =>
    years ? Math.abs(d.min_weight - years.min) + Math.abs(d.max_weight - years.max) : 0;

  const overlapping: BackofficeDate[] = [];
  const named: BackofficeDate[] = [];
  for (const date of dates) {
    if (years && date.min_weight <= years.max && date.max_weight >= years.min) {
      overlapping.push(date);
    } else if (words.every((word) => normalizeDateLabel(date.date).includes(word))) {
      named.push(date);
    }
  }
  return { overlapping: overlapping.sort((a, b) => distance(a) - distance(b)), named };
}
