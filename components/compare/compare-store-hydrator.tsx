'use client';

import * as React from 'react';

import { useCompareSetupsStore } from '@/stores/compare-setups-store';
import { useCompareStore } from '@/stores/compare-store';

/**
 * Loads the persisted Compare selection (sessionStorage) and the saved Compare
 * setups (localStorage) after mount. Both stores are created with
 * `skipHydration` so the server-rendered markup (empty selection) and the
 * client's first render agree; see stores/compare-store.ts.
 */
export function CompareStoreHydrator() {
  React.useEffect(() => {
    void useCompareStore.persist.rehydrate();
    void useCompareSetupsStore.persist.rehydrate();
  }, []);

  return null;
}
