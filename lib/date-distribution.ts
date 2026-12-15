/** Records whose date has no numeric year, such as "probably early 13C", are indexed as year 0. */
export function splitYearZero(distribution: Record<string, number> = {}): {
  years: Record<string, number>;
  noYearCount: number;
} {
  const { '0': noYearCount = 0, ...years } = distribution;
  return { years, noYearCount };
}
