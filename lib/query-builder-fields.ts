/**
 * The search fields offered per result type, out of those api/apps/search/registry.py lists as
 * filterable or searchable.
 */
import type { ResultType } from '@/lib/search-types';

/** Full-text searchable fields (Meilisearch searchableAttributes). */
export const SEARCHABLE_FIELDS_BY_TYPE: Record<ResultType, string[]> = {
  manuscripts: [
    'display_label',
    'repository_name',
    'repository_city',
    'shelfmark',
    'catalogue_numbers',
    'type',
    'description',
  ],
  images: ['locus', 'repository_name', 'shelfmark', 'components', 'features'],
  scribes: ['name', 'scriptorium'],
  hands: ['name', 'scribe', 'place', 'description', 'repository_name', 'shelfmark'],
  graphs: [
    'display_label',
    'repository_name',
    'shelfmark',
    'allograph',
    'character',
    'hand_name',
    'scribe',
    'components',
  ],
  texts: [
    'content',
    'repository_name',
    'shelfmark',
    'catalogue_numbers',
    'text_type',
    'places',
    'people',
  ],
  clauses: ['content', 'translation', 'clause_type', 'repository_name', 'shelfmark'],
  people: ['name', 'person_type', 'ref', 'repository_name', 'shelfmark'],
  places: ['name', 'place_type', 'ref', 'repository_name', 'shelfmark'],
};

/** Filterable fields (Meilisearch filterableAttributes). */
const FILTERABLE_FIELDS_BY_TYPE: Record<ResultType, string[]> = {
  manuscripts: [
    'id',
    'repository_name',
    'repository_city',
    'shelfmark',
    'catalogue_numbers',
    'date',
    'date_min',
    'date_max',
    'type',
    'format',
    'number_of_images',
    'image_availability',
    'description',
  ],
  images: [
    'id',
    'locus',
    'repository_name',
    'repository_city',
    'shelfmark',
    'date',
    'date_min',
    'date_max',
    'type',
    'number_of_annotations',
    'components',
    'features',
    'component_features',
    'positions',
  ],
  scribes: ['id', 'name', 'period', 'scriptorium', 'date_min', 'date_max'],
  hands: [
    'id',
    'name',
    'scribe',
    'place',
    'repository_name',
    'repository_city',
    'shelfmark',
    'catalogue_numbers',
    'date',
    'date_min',
    'date_max',
    'manuscript_date_min',
    'manuscript_date_max',
  ],
  graphs: [
    'id',
    'repository_name',
    'repository_city',
    'shelfmark',
    'date',
    'date_min',
    'date_max',
    'type',
    'locus',
    'place',
    'hand_name',
    'scribe',
    'hand_date_min',
    'hand_date_max',
    'components',
    'features',
    'component_features',
    'positions',
    'allograph',
    'character',
    'character_type',
    'is_annotated',
  ],
  texts: [
    'id',
    'repository_name',
    'repository_city',
    'shelfmark',
    'text_type',
    'date',
    'date_min',
    'date_max',
    'type',
    'status',
    'language',
    'places',
    'people',
    'granters',
    'beneficiaries',
    'witnesses',
  ],
  clauses: [
    'id',
    'clause_type',
    'text_type',
    'repository_name',
    'repository_city',
    'shelfmark',
    'date_min',
    'date_max',
    'type',
    'status',
  ],
  people: [
    'id',
    'name',
    'person_type',
    'ref',
    'text_type',
    'repository_name',
    'repository_city',
    'shelfmark',
    'date_min',
    'date_max',
    'type',
    'status',
  ],
  places: [
    'id',
    'name',
    'place_type',
    'ref',
    'text_type',
    'repository_name',
    'repository_city',
    'shelfmark',
    'date_min',
    'date_max',
    'type',
    'status',
  ],
};

/** Fields that support numeric comparisons in the query builder. `date` is a label, so not one. */
const NUMERIC_FIELDS = new Set([
  'id',
  'number_of_images',
  'number_of_annotations',
  'date_min',
  'date_max',
  'hand_date_min',
  'hand_date_max',
  'manuscript_date_min',
  'manuscript_date_max',
]);

const _fieldOptionsCache = new Map<ResultType, string[]>();

export function mergedFieldOptions(resultType: ResultType): string[] {
  const cached = _fieldOptionsCache.get(resultType);
  if (cached) return cached;
  const a = new Set<string>([
    ...(FILTERABLE_FIELDS_BY_TYPE[resultType] ?? []),
    ...(SEARCHABLE_FIELDS_BY_TYPE[resultType] ?? []),
  ]);
  const result = [...a].sort((x, y) => x.localeCompare(y));
  _fieldOptionsCache.set(resultType, result);
  return result;
}

/** The other fields can only be searched, with a "contains" condition. */
export function isFilterableField(resultType: ResultType, field: string): boolean {
  return FILTERABLE_FIELDS_BY_TYPE[resultType].includes(field);
}

export function isNumericField(resultType: ResultType, field: string): boolean {
  return NUMERIC_FIELDS.has(field) && isFilterableField(resultType, field);
}
