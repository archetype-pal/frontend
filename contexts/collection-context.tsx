'use client';

import { getCollectionItemKey } from '@/lib/collection-display';
import * as React from 'react';

import {
  addCollection,
  COLLECTION_STORAGE_KEY,
  createCollectionId,
  createDefaultCollectionStorage,
  deleteCollection,
  duplicateCollection,
  getActiveCollection,
  hasCollectionName,
  loadCollectionStorage,
  normalizeCollectionName,
  renameCollection,
  saveCollectionStorage,
  setActiveCollection,
  updateActiveCollectionItems,
  type CollectionItem,
  type CollectionStorageState,
  type NamedCollection,
} from '@/lib/collection-storage';

export type { CollectionItem, NamedCollection } from '@/lib/collection-storage';

type CollectionContextType = {
  items: CollectionItem[];
  collections: NamedCollection[];
  activeCollection: NamedCollection;
  // False until localStorage has been read after mount; until then `items` is
  // the empty default, not the user's real collection.
  isHydrated: boolean;
  addItem: (item: CollectionItem) => void;
  mergeCollectionItems: (collectionId: string, items: CollectionItem[]) => void;
  removeItem: (id: number, type: 'image' | 'graph') => void;
  removeItems: (items: Array<Pick<CollectionItem, 'id' | 'type'>>) => void;
  isInCollection: (id: number, type: 'image' | 'graph') => boolean;
  clearCollection: () => void;
  createCollection: (name: string, items?: CollectionItem[]) => boolean;
  switchCollection: (collectionId: string) => void;
  renameActiveCollection: (name: string) => boolean;
  duplicateActiveCollection: (name: string) => boolean;
  deleteActiveCollection: () => boolean;
};

const CollectionContext = React.createContext<CollectionContextType | undefined>(undefined);

function mergeDefinedItemFields(current: CollectionItem, update: CollectionItem): CollectionItem {
  return Object.fromEntries([
    ...Object.entries(current),
    ...Object.entries(update).filter(([, value]) => value !== undefined),
  ]) as CollectionItem;
}

export function CollectionProvider({ children }: { children: React.ReactNode }) {
  // Always start with an empty collection to avoid hydration mismatch.
  const [storageState, setStorageState] = React.useState(createDefaultCollectionStorage);
  const [isHydrated, setIsHydrated] = React.useState(false);
  const activeCollection = React.useMemo(() => getActiveCollection(storageState), [storageState]);
  const items = activeCollection.items;

  // Load from localStorage only on client after mount
  React.useEffect(() => {
    const loaded = loadCollectionStorage(localStorage);
    let isCancelled = false;

    queueMicrotask(() => {
      if (isCancelled) return;
      setStorageState(loaded);
      setIsHydrated(true);
    });

    return () => {
      isCancelled = true;
    };
  }, []);

  // States taken over from another tab. Storing one again could undo what that tab stored since.
  const receivedRef = React.useRef(new WeakSet<CollectionStorageState>());
  React.useEffect(() => {
    if (isHydrated && !receivedRef.current.has(storageState)) {
      saveCollectionStorage(localStorage, storageState);
    }
  }, [storageState, isHydrated]);

  // Every change stores all the collections, so this tab has to follow what another tab stored,
  // or its next change would put the older copy back.
  React.useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== null && event.key !== COLLECTION_STORAGE_KEY) return;
      const stored = loadCollectionStorage(localStorage);
      setStorageState((prev) => {
        // Each tab stays on its own collection, unless the other tab deleted it.
        const next = { ...setActiveCollection(stored, prev.activeCollectionId) };
        receivedRef.current.add(next);
        return next;
      });
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const addItem = React.useCallback((item: CollectionItem) => {
    setStorageState((prev) =>
      updateActiveCollectionItems(prev, (items) => {
        const existingIndex = items.findIndex(
          (current) => current.id === item.id && current.type === item.type
        );
        if (existingIndex !== -1) {
          return items.map((current, index) =>
            index === existingIndex ? mergeDefinedItemFields(current, item) : current
          );
        }
        return [...items, item];
      })
    );
  }, []);

  const mergeCollectionItems = React.useCallback(
    (collectionId: string, updates: CollectionItem[]) => {
      const updateByKey = new Map(updates.map((item) => [getCollectionItemKey(item), item]));
      if (updateByKey.size === 0) return;

      setStorageState((prev) => ({
        ...prev,
        collections: prev.collections.map((collection) =>
          collection.id === collectionId
            ? {
                ...collection,
                items: collection.items.map((item) => {
                  const update = updateByKey.get(getCollectionItemKey(item));
                  return update ? mergeDefinedItemFields(item, update) : item;
                }),
              }
            : collection
        ),
      }));
    },
    []
  );

  const removeItem = React.useCallback((id: number, type: 'image' | 'graph') => {
    setStorageState((prev) =>
      updateActiveCollectionItems(prev, (items) =>
        items.filter((item) => !(item.id === id && item.type === type))
      )
    );
  }, []);

  const removeItems = React.useCallback(
    (itemsToRemove: Array<Pick<CollectionItem, 'id' | 'type'>>) => {
      const keys = new Set(itemsToRemove.map((item) => getCollectionItemKey(item)));
      if (keys.size === 0) return;

      setStorageState((prev) =>
        updateActiveCollectionItems(prev, (items) =>
          items.filter((item) => !keys.has(getCollectionItemKey(item)))
        )
      );
    },
    []
  );

  const collectionSet = React.useMemo(
    () => new Set(items.map((i) => getCollectionItemKey(i))),
    [items]
  );

  const isInCollection = React.useCallback(
    (id: number, type: 'image' | 'graph') => collectionSet.has(`${type}:${id}`),
    [collectionSet]
  );

  const clearCollection = React.useCallback(() => {
    setStorageState((prev) => updateActiveCollectionItems(prev, () => []));
  }, []);

  const createCollection = React.useCallback(
    (requestedName: string, items: CollectionItem[] = []) => {
      const name = normalizeCollectionName(requestedName);
      if (!name || hasCollectionName(storageState, name)) return false;

      const id = createCollectionId();
      setStorageState((prev) => addCollection(prev, { id, name }, items));
      return true;
    },
    [storageState]
  );

  const switchCollection = React.useCallback((collectionId: string) => {
    setStorageState((prev) => setActiveCollection(prev, collectionId));
  }, []);

  const renameActiveCollection = React.useCallback(
    (requestedName: string) => {
      const name = normalizeCollectionName(requestedName);
      if (!name || hasCollectionName(storageState, name, activeCollection.id)) return false;

      setStorageState((prev) => renameCollection(prev, activeCollection.id, name));
      return true;
    },
    [activeCollection.id, storageState]
  );

  const duplicateActiveCollection = React.useCallback(
    (requestedName: string) => {
      const name = normalizeCollectionName(requestedName);
      if (!name || hasCollectionName(storageState, name)) return false;

      const id = createCollectionId();
      setStorageState((prev) => duplicateCollection(prev, activeCollection.id, { id, name }));
      return true;
    },
    [activeCollection.id, storageState]
  );

  const deleteActiveCollection = React.useCallback(() => {
    if (storageState.collections.length <= 1) return false;

    setStorageState((prev) => deleteCollection(prev, activeCollection.id));
    return true;
  }, [activeCollection.id, storageState.collections.length]);

  const value = React.useMemo(
    () => ({
      items,
      collections: storageState.collections,
      activeCollection,
      isHydrated,
      addItem,
      mergeCollectionItems,
      removeItem,
      removeItems,
      isInCollection,
      clearCollection,
      createCollection,
      switchCollection,
      renameActiveCollection,
      duplicateActiveCollection,
      deleteActiveCollection,
    }),
    [
      items,
      storageState.collections,
      activeCollection,
      isHydrated,
      addItem,
      mergeCollectionItems,
      removeItem,
      removeItems,
      isInCollection,
      clearCollection,
      createCollection,
      switchCollection,
      renameActiveCollection,
      duplicateActiveCollection,
      deleteActiveCollection,
    ]
  );

  return <CollectionContext.Provider value={value}>{children}</CollectionContext.Provider>;
}

export function useCollection() {
  const context = React.useContext(CollectionContext);
  if (context === undefined) {
    throw new Error('useCollection must be used within a CollectionProvider');
  }
  return context;
}
