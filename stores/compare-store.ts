import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

import { sanitizeCompareViews, type CompareViews } from '@/lib/compare-setup';
import { isRecord } from '@/lib/is-record';

/** A manuscript (item-part) staged for side-by-side comparison. */
export interface CompareItem {
  itemPartId: number;
  displayLabel: string;
  shelfmark?: string;
  repositoryLabel?: string;
}

/** Mirador renders each compared manuscript in its own window; beyond a
 * handful the mosaic layout stops being usable, so the selection is capped
 * (see issue #110 UX discussion). */
export const MAX_COMPARE_ITEMS = 4;

interface CompareState {
  items: CompareItem[];
  /** Last known folio and viewport of each manuscript's window, by item-part id. */
  views: CompareViews;
  /** The saved setup this selection was opened from (or last saved as); Save updates it. */
  activeSetupId: string | null;
  /**
   * Bumped whenever the selection is replaced wholesale (a saved setup or a
   * shared link is opened), so the viewer reboots into the new views even when
   * the manuscripts are the same.
   */
  viewRevision: number;
  isInCompare: (itemPartId: number) => boolean;
  /** Returns false (no-op) when the item is already staged or the cap is reached. */
  addItem: (item: CompareItem) => boolean;
  removeItem: (itemPartId: number) => void;
  clear: () => void;
  /** Records what the viewer currently shows; doesn't reboot it. */
  setViews: (views: CompareViews) => void;
  setActiveSetupId: (id: string | null) => void;
  /** Swaps in a whole setup (items capped at MAX_COMPARE_ITEMS) and reboots the viewer. */
  replaceSelection: (
    items: CompareItem[],
    views: CompareViews,
    activeSetupId: string | null
  ) => void;
}

export const useCompareStore = create<CompareState>()(
  persist(
    (set, get) => ({
      items: [],
      views: {},
      activeSetupId: null,
      viewRevision: 0,

      isInCompare: (itemPartId) => get().items.some((item) => item.itemPartId === itemPartId),

      addItem: (item) => {
        const { items } = get();
        if (
          items.length >= MAX_COMPARE_ITEMS ||
          items.some((i) => i.itemPartId === item.itemPartId)
        ) {
          return false;
        }
        set({ items: [...items, item] });
        return true;
      },

      removeItem: (itemPartId) => {
        set((state) => {
          const views = { ...state.views };
          delete views[itemPartId];
          const items = state.items.filter((item) => item.itemPartId !== itemPartId);
          // What is added to an emptied page is a new comparison, not the saved one.
          return { items, views, activeSetupId: items.length > 0 ? state.activeSetupId : null };
        });
      },

      clear: () => set({ items: [], views: {}, activeSetupId: null }),

      setViews: (views) => set({ views }),

      setActiveSetupId: (activeSetupId) => set({ activeSetupId }),

      replaceSelection: (items, views, activeSetupId) =>
        set((state) => {
          const kept = items.slice(0, MAX_COMPARE_ITEMS);
          const keptViews: CompareViews = {};
          for (const item of kept) {
            if (views[item.itemPartId]) keptViews[item.itemPartId] = views[item.itemPartId];
          }
          return {
            items: kept,
            views: keptViews,
            activeSetupId,
            viewRevision: state.viewRevision + 1,
          };
        }),
    }),
    {
      // Session-scoped staging area, distinct from the persistent, named
      // Collections (lib/collection-storage.ts) — closing the tab clears it.
      name: 'compare-selection',
      storage: createJSONStorage(() => sessionStorage),
      // Don't read sessionStorage at import time: the server renders an empty
      // selection and the client's first render must match it, or every page
      // with the header logs a hydration mismatch. `CompareStoreHydrator`
      // (mounted once in app/layout.tsx) rehydrates after mount, the same
      // way collection-context.tsx loads its localStorage state.
      skipHydration: true,
      partialize: (state) => ({
        items: state.items,
        views: state.views,
        activeSetupId: state.activeSetupId,
      }),
      merge: (persisted, current) => {
        if (!isRecord(persisted)) return current;
        return {
          ...current,
          items: Array.isArray(persisted.items)
            ? (persisted.items as CompareItem[])
            : current.items,
          views: sanitizeCompareViews(persisted.views),
          activeSetupId:
            typeof persisted.activeSetupId === 'string' ? persisted.activeSetupId : null,
        };
      },
    }
  )
);

/** Whether `CompareStoreHydrator` has read sessionStorage yet; until then `items` is the empty default. */
export function useCompareStoreHydrated(): boolean {
  return useSyncExternalStore(
    (onChange) => useCompareStore.persist.onFinishHydration(onChange),
    () => useCompareStore.persist.hasHydrated(),
    () => false
  );
}
