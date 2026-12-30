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

    // Every change stores the whole list, so a tab has to follow what another one saved,
    // or its next change would put the older list back.
    const onStorage = (event: StorageEvent) => {
      if (event.key === null || event.key === useCompareSetupsStore.persist.getOptions().name) {
        void useCompareSetupsStore.persist.rehydrate();
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  return null;
}
