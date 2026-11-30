import { apiFetch } from '@/lib/api-fetch';
import type { Manuscript } from '@/types/manuscript';
import type { ManuscriptListItem } from '@/types/search';
import type { CompareItem } from '@/stores/compare-store';

/** A manuscript search result, as a Compare selection item. */
export function manuscriptToCompareItem(item: ManuscriptListItem): CompareItem {
  return {
    itemPartId: item.id,
    displayLabel: item.display_label || item.shelfmark || `Manuscript #${item.id}`,
    shelfmark: item.shelfmark || undefined,
    repositoryLabel: item.repository_name || undefined,
  };
}

/** A manuscript's detail record, as a Compare selection item (same labels as its page's toggle). */
export function manuscriptDetailToCompareItem(manuscript: Manuscript): CompareItem {
  return {
    itemPartId: manuscript.id,
    displayLabel: manuscript.display_label?.trim() || `Manuscript #${manuscript.id}`,
    shelfmark: manuscript.current_item?.shelfmark || undefined,
    repositoryLabel: manuscript.current_item?.repository?.label || undefined,
  };
}

/**
 * The Compare items for `itemPartIds`, in order. Ids already in `known` reuse
 * its labels; the rest are looked up on the public API. An id that can't be
 * loaded (deleted, unpublished, network error) lands in `missing` instead of
 * failing the whole list.
 */
export async function resolveCompareItems(
  itemPartIds: number[],
  known: CompareItem[],
  fetchItem: (path: string) => Promise<Response> = apiFetch
): Promise<{ items: CompareItem[]; missing: number[] }> {
  const results = await Promise.all(
    itemPartIds.map(async (id): Promise<CompareItem | null> => {
      const cached = known.find((item) => item.itemPartId === id);
      if (cached) return cached;
      try {
        const response = await fetchItem(`/api/v1/manuscripts/item-parts/${id}/`);
        if (!response.ok) return null;
        return manuscriptDetailToCompareItem((await response.json()) as Manuscript);
      } catch {
        return null;
      }
    })
  );

  const items: CompareItem[] = [];
  const missing: number[] = [];
  results.forEach((item, index) => {
    if (item) items.push(item);
    else missing.push(itemPartIds[index]);
  });
  return { items, missing };
}
