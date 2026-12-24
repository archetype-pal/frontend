import { useCallback } from 'react';
import { useTranslations } from 'next-intl';

import { useModelLabels } from '@/contexts/model-labels-context';
import { humanizeSortField, sortLabelKey } from '@/lib/search-sort';

/** The name a reader sees for a field of the search index, the same wherever it is offered. */
export function useSearchFieldLabel(resultType?: string): (attribute: string) => string {
  const t = useTranslations('search');
  const { getLabel } = useModelLabels();

  return useCallback(
    (attribute: string) => {
      // A site can add a sortable attribute without shipping a translation for
      // it; fall back to a humanized name rather than rendering a raw key.
      const key = `sortFields.${sortLabelKey(attribute, resultType)}`;
      const translated = t.has(key) ? t(key, { itemDate: getLabel('fieldItemDate') }) : '';
      return translated || humanizeSortField(attribute);
    },
    [t, resultType, getLabel]
  );
}
