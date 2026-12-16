import type { ModelLabelKey } from './model-labels';
import type { ResultType } from './search-types';
import { getColumnLabel, SEARCH_RESULT_CONFIG } from './search-types';
import { formatFacetTitle } from './search-query';

/** Result types whose display name is controlled by a model label. */
const RESULT_TYPE_LABEL_KEYS: Record<ResultType, ModelLabelKey> = {
  manuscripts: 'appManuscripts',
  images: 'searchCategoryImages',
  scribes: 'searchCategoryScribes',
  hands: 'searchCategoryHands',
  graphs: 'searchCategoryGraphs',
  texts: 'searchCategoryTexts',
  clauses: 'searchCategoryClauses',
  people: 'searchCategoryPeople',
  places: 'searchCategoryPlaces',
};

/**
 * Return the user-facing label for a result type, resolving it from
 * model labels when a custom translation exists.
 */
export function resolveResultTypeLabel(
  type: ResultType,
  getLabel?: (key: ModelLabelKey) => string
): string {
  const labelKey = RESULT_TYPE_LABEL_KEYS[type];
  if (labelKey && getLabel) return getLabel(labelKey);
  return SEARCH_RESULT_CONFIG[type].label;
}

const ITEM_DATE_COLUMN = 'Text Date';
const ITEM_DATE_FACET = 'text_date';
const TYPES_FILTERED_BY_ITEM_DATE: readonly ResultType[] = [
  'manuscripts',
  'images',
  'texts',
  'clauses',
  'people',
  'places',
];

export function resolveColumnLabel(
  type: ResultType,
  column: string,
  getLabel?: (key: ModelLabelKey) => string
): string {
  if (column === ITEM_DATE_COLUMN && getLabel) return getLabel('fieldItemDate');
  return getColumnLabel(type, column);
}

export function resolveFacetTitle(
  facetKey: string,
  type: ResultType,
  getLabel?: (key: ModelLabelKey) => string
): string {
  if (facetKey === ITEM_DATE_FACET && getLabel && TYPES_FILTERED_BY_ITEM_DATE.includes(type)) {
    return getLabel('fieldItemDate');
  }
  return formatFacetTitle(facetKey, type);
}
