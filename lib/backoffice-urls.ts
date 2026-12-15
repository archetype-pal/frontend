export type BackofficeKind = 'manuscript' | 'item-part' | 'scribe' | 'hand' | 'publication';

export function backofficeUrlFor(
  kind: BackofficeKind,
  id: string | number,
  historicalItemId?: number
): string {
  switch (kind) {
    // The manuscript workspace is keyed by HistoricalItem id.
    case 'manuscript':
      return `/backoffice/manuscripts/${id}`;
    // An ItemPart id is from a different table. With the part's HistoricalItem id
    // the link opens the workspace on that part; without it, the resolver route
    // looks the item up and redirects there. archetype-pal/frontend#142
    case 'item-part':
      return historicalItemId == null
        ? `/backoffice/item-parts/${id}`
        : `/backoffice/manuscripts/${historicalItemId}?tab=parts&part=${id}`;
    case 'scribe':
      return `/backoffice/scribes/${id}`;
    case 'hand':
      return `/backoffice/hands/${id}`;
    case 'publication':
      return `/backoffice/publications/${id}`;
  }
}

/**
 * Whether an item part has a page on the public site. The API hides a part with
 * no current location, and the import's placeholder part (a negative id).
 */
export function hasPublicPage(part: { id: number; current_item: number | null }): boolean {
  return part.id > 0 && part.current_item !== null;
}
