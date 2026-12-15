import { apiFetch } from '@/lib/api-fetch';
import type { ManuscriptImage } from '@/types/manuscript-image';

interface PaginatedItemImages {
  results?: ManuscriptImage[];
}

/** Every image of an item part, in the API's order: by locus; images sharing a locus have no defined order. */
export async function fetchItemPartImages(itemPartId: number): Promise<ManuscriptImage[]> {
  const response = await apiFetch(
    `/api/v1/manuscripts/item-images/?item_part=${itemPartId}&limit=100`,
    { cache: 'no-store' }
  );
  if (!response.ok) return [];
  const data: PaginatedItemImages | ManuscriptImage[] = await response.json();
  return Array.isArray(data) ? data : (data.results ?? []);
}
