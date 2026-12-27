import type { Allograph } from '@/types/allographs';

/**
 * The positions an annotation keeps when its letter changes: those the new letter lists. A letter
 * that lists none says nothing about positions (imported data may lack the lists), so all stay.
 */
export function positionsKeptUnder(
  allograph: Pick<Allograph, 'positions'> | null | undefined,
  positionIds: number[]
): number[] {
  if (!allograph || allograph.positions.length === 0) return positionIds;
  const listed = new Set(allograph.positions.map((position) => position.id));
  return positionIds.filter((id) => listed.has(id));
}
