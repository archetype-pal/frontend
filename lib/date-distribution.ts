/** Undated records are indexed as year 0, which is not a year to plot. */
export function splitUndated(distribution: Record<string, number> = {}): {
  dated: Record<string, number>;
  undatedCount: number;
} {
  const { '0': undatedCount = 0, ...dated } = distribution;
  return { dated, undatedCount };
}
