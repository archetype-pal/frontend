import { useSyncExternalStore } from 'react';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';

import { sanitizeCompareViews, type CompareViews } from '@/lib/compare-setup';
import { newId } from '@/lib/id';
import { isRecord } from '@/lib/is-record';
import { MAX_COMPARE_ITEMS, type CompareItem } from '@/stores/compare-store';

/** A named Compare setup the visitor kept: the manuscripts plus each window's folio and viewport. */
export interface SavedCompareSetup {
  id: string;
  name: string;
  items: CompareItem[];
  views: CompareViews;
  /** ISO 8601. */
  createdAt: string;
  /** ISO 8601. */
  updatedAt: string;
}

interface CompareSetupsState {
  setups: SavedCompareSetup[];
  /** Saves a new setup and returns it. */
  create: (name: string, items: CompareItem[], views: CompareViews) => SavedCompareSetup;
  /** Overwrites a setup's contents; returns false when it no longer exists. */
  update: (id: string, items: CompareItem[], views: CompareViews) => boolean;
  rename: (id: string, name: string) => void;
  remove: (id: string) => void;
  /** Puts back a setup removed with `remove` (the Undo of a delete). */
  restore: (setup: SavedCompareSetup) => void;
}

const STORAGE_KEY = 'compare-setups';
const STORAGE_VERSION = 1;

/** The longest name kept; longer ones are cut, not refused. */
export const MAX_SETUP_NAME_LENGTH = 120;

function normalizeName(name: string): string {
  return name.trim().slice(0, MAX_SETUP_NAME_LENGTH);
}

function isCompareItem(value: unknown): value is CompareItem {
  return (
    isRecord(value) &&
    typeof value.itemPartId === 'number' &&
    Number.isInteger(value.itemPartId) &&
    value.itemPartId > 0 &&
    typeof value.displayLabel === 'string' &&
    (value.shelfmark === undefined || typeof value.shelfmark === 'string') &&
    (value.repositoryLabel === undefined || typeof value.repositoryLabel === 'string')
  );
}

/** A stored setup, or null when it's malformed (dropped on load rather than crashing the page). */
function sanitizeSetup(value: unknown): SavedCompareSetup | null {
  if (
    !isRecord(value) ||
    typeof value.id !== 'string' ||
    typeof value.name !== 'string' ||
    typeof value.createdAt !== 'string' ||
    typeof value.updatedAt !== 'string' ||
    Number.isNaN(Date.parse(value.updatedAt)) ||
    !Array.isArray(value.items)
  ) {
    return null;
  }
  const items = value.items.filter(isCompareItem).slice(0, MAX_COMPARE_ITEMS);
  if (items.length === 0) return null;
  return {
    id: value.id,
    name: value.name,
    items,
    views: sanitizeCompareViews(value.views),
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  };
}

function viewsFor(items: CompareItem[], views: CompareViews): CompareViews {
  const kept: CompareViews = {};
  for (const item of items) {
    if (views[item.itemPartId]) kept[item.itemPartId] = views[item.itemPartId];
  }
  return kept;
}

export const useCompareSetupsStore = create<CompareSetupsState>()(
  persist(
    (set, get) => ({
      setups: [],

      create: (name, items, views) => {
        const now = new Date().toISOString();
        const kept = items.slice(0, MAX_COMPARE_ITEMS);
        const setup: SavedCompareSetup = {
          id: newId('compare'),
          name: normalizeName(name),
          items: kept,
          views: viewsFor(kept, views),
          createdAt: now,
          updatedAt: now,
        };
        set((state) => ({ setups: [setup, ...state.setups] }));
        return setup;
      },

      update: (id, items, views) => {
        if (!get().setups.some((setup) => setup.id === id)) return false;
        const kept = items.slice(0, MAX_COMPARE_ITEMS);
        const updatedAt = new Date().toISOString();
        set((state) => ({
          setups: state.setups.map((setup) =>
            setup.id === id
              ? { ...setup, items: kept, views: viewsFor(kept, views), updatedAt }
              : setup
          ),
        }));
        return true;
      },

      rename: (id, name) => {
        const normalized = normalizeName(name);
        if (!normalized) return;
        set((state) => ({
          setups: state.setups.map((setup) =>
            setup.id === id
              ? { ...setup, name: normalized, updatedAt: new Date().toISOString() }
              : setup
          ),
        }));
      },

      remove: (id) => {
        set((state) => ({ setups: state.setups.filter((setup) => setup.id !== id) }));
      },

      restore: (setup) => {
        set((state) =>
          state.setups.some((existing) => existing.id === setup.id)
            ? state
            : { setups: [setup, ...state.setups] }
        );
      },
    }),
    {
      // Persistent and named, unlike the session-scoped Compare selection
      // (compare-store.ts) — the same split as staging vs. Collections.
      name: STORAGE_KEY,
      version: STORAGE_VERSION,
      storage: createJSONStorage(() => localStorage),
      // Rehydrated after mount by CompareStoreHydrator, for the same
      // SSR-hydration reason as compare-store.ts.
      skipHydration: true,
      partialize: (state) => ({ setups: state.setups }),
      merge: (persisted, current) => {
        if (!isRecord(persisted) || !Array.isArray(persisted.setups)) return current;
        const setups = persisted.setups
          .map(sanitizeSetup)
          .filter((setup): setup is SavedCompareSetup => setup !== null);
        return { ...current, setups };
      },
    }
  )
);

/** Whether the saved setups have been read from localStorage yet. */
export function useCompareSetupsHydrated(): boolean {
  return useSyncExternalStore(
    (onChange) => useCompareSetupsStore.persist.onFinishHydration(onChange),
    () => useCompareSetupsStore.persist.hasHydrated(),
    () => false
  );
}
