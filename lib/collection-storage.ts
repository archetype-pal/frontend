import { isRecord } from '@/lib/is-record';
import { getCollectionItemKey } from '@/lib/collection-display';

export type CollectionItem = {
  id: number;
  type: 'image' | 'graph';
  item_part?: number | null;
  item_image?: number | null;
  image_iiif?: string;
  coordinates?: string;
  annotation_type?: string | null;
  allograph?: string;
  character?: string;
  character_type?: string;
  hand_name?: string;
  display_label?: string;
  shelfmark?: string;
  locus?: string;
  repository_name?: string;
  repository_city?: string;
  date?: string;
  [key: string]: unknown;
};

export type NamedCollection = {
  id: string;
  name: string;
  items: CollectionItem[];
};

export type CollectionStorageState = {
  version: typeof COLLECTION_STORAGE_VERSION;
  activeCollectionId: string;
  collections: NamedCollection[];
};

type StorageReader = Pick<Storage, 'getItem'>;
type StorageWriter = Pick<Storage, 'setItem' | 'removeItem'>;

export const COLLECTION_STORAGE_VERSION = 2;
export const COLLECTION_STORAGE_KEY = 'archetype_collections';
/** The single-collection key the app wrote before the versioned format; read once, then removed. */
export const LEGACY_COLLECTION_STORAGE_KEY = 'archetype_collection';
export const MAX_COLLECTION_NAME_LENGTH = 100;

const DEFAULT_COLLECTION_ID = 'default';
const DEFAULT_COLLECTION_NAME = 'Collection';

function sanitizeItems(value: unknown): CollectionItem[] {
  if (!Array.isArray(value)) return [];

  const items: CollectionItem[] = [];
  const seen = new Set<string>();

  for (const item of value) {
    if (
      !isRecord(item) ||
      typeof item.id !== 'number' ||
      !Number.isFinite(item.id) ||
      (item.type !== 'image' && item.type !== 'graph')
    ) {
      continue;
    }

    const key = getCollectionItemKey({ id: item.id, type: item.type });
    if (seen.has(key)) continue;

    seen.add(key);
    items.push({ ...item, id: item.id, type: item.type });
  }

  return items;
}

function readLegacyItems(storage: StorageReader): CollectionItem[] {
  const raw = storage.getItem(LEGACY_COLLECTION_STORAGE_KEY);
  if (raw === null) return [];
  try {
    return sanitizeItems(JSON.parse(raw));
  } catch {
    return [];
  }
}

function parseVersionedState(raw: string): CollectionStorageState | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (
      !isRecord(parsed) ||
      parsed.version !== COLLECTION_STORAGE_VERSION ||
      !Array.isArray(parsed.collections)
    ) {
      return null;
    }

    const collections: NamedCollection[] = [];
    const seenIds = new Set<string>();

    for (const collection of parsed.collections) {
      if (
        !isRecord(collection) ||
        typeof collection.id !== 'string' ||
        collection.id.length === 0 ||
        typeof collection.name !== 'string' ||
        collection.name.trim().length === 0 ||
        !Array.isArray(collection.items) ||
        seenIds.has(collection.id)
      ) {
        continue;
      }

      seenIds.add(collection.id);
      collections.push({
        id: collection.id,
        name: collection.name.trim(),
        items: sanitizeItems(collection.items),
      });
    }

    if (collections.length === 0) return null;

    const requestedActiveId =
      typeof parsed.activeCollectionId === 'string' ? parsed.activeCollectionId : '';
    const activeCollectionId = collections.some((collection) => collection.id === requestedActiveId)
      ? requestedActiveId
      : collections[0].id;

    return {
      version: COLLECTION_STORAGE_VERSION,
      activeCollectionId,
      collections,
    };
  } catch {
    return null;
  }
}

export function createDefaultCollectionStorage(
  items: CollectionItem[] = []
): CollectionStorageState {
  return {
    version: COLLECTION_STORAGE_VERSION,
    activeCollectionId: DEFAULT_COLLECTION_ID,
    collections: [
      {
        id: DEFAULT_COLLECTION_ID,
        name: DEFAULT_COLLECTION_NAME,
        items: sanitizeItems(items),
      },
    ],
  };
}

/**
 * The stored collections. Versioned data that will not parse is replaced by a fresh default on
 * the next save. A browser that last ran before the versioned format has only the legacy key:
 * its items become the default collection, once, and `saveCollectionStorage` then removes the key.
 */
export function loadCollectionStorage(storage: StorageReader): CollectionStorageState {
  const versionedRaw = storage.getItem(COLLECTION_STORAGE_KEY);
  const state = versionedRaw === null ? null : parseVersionedState(versionedRaw);
  return state ?? createDefaultCollectionStorage(readLegacyItems(storage));
}

export function getActiveCollection(state: CollectionStorageState): NamedCollection {
  return (
    state.collections.find((collection) => collection.id === state.activeCollectionId) ??
    state.collections[0]
  );
}

export function updateActiveCollectionItems(
  state: CollectionStorageState,
  update: (items: CollectionItem[]) => CollectionItem[]
): CollectionStorageState {
  const activeCollection = getActiveCollection(state);

  return {
    ...state,
    collections: state.collections.map((collection) =>
      collection.id === activeCollection.id
        ? { ...collection, items: update(collection.items) }
        : collection
    ),
  };
}

export function normalizeCollectionName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').slice(0, MAX_COLLECTION_NAME_LENGTH);
}

export function getAvailableCollectionName(
  collections: Array<Pick<NamedCollection, 'name'>>,
  requestedName: string
): string {
  const baseName = normalizeCollectionName(requestedName);
  if (!baseName) return '';

  const existingNames = new Set(
    collections.map((collection) => collection.name.toLocaleLowerCase())
  );
  if (!existingNames.has(baseName.toLocaleLowerCase())) return baseName;

  let suffixNumber = 2;
  while (true) {
    const suffix = ` (${suffixNumber})`;
    const candidate = `${baseName.slice(0, MAX_COLLECTION_NAME_LENGTH - suffix.length).trimEnd()}${suffix}`;
    if (!existingNames.has(candidate.toLocaleLowerCase())) return candidate;
    suffixNumber += 1;
  }
}

export function createCollectionId(randomSource: Crypto = crypto): string {
  if (typeof randomSource.randomUUID === 'function') {
    return randomSource.randomUUID();
  }

  const values = randomSource.getRandomValues(new Uint32Array(4));
  return Array.from(values, (value) => value.toString(16).padStart(8, '0')).join('-');
}

export function hasCollectionName(
  state: CollectionStorageState,
  name: string,
  ignoredCollectionId?: string
): boolean {
  const normalizedName = normalizeCollectionName(name).toLocaleLowerCase();
  if (!normalizedName) return false;

  return state.collections.some(
    (collection) =>
      collection.id !== ignoredCollectionId &&
      collection.name.toLocaleLowerCase() === normalizedName
  );
}

export function addCollection(
  state: CollectionStorageState,
  collection: Pick<NamedCollection, 'id' | 'name'>,
  items: CollectionItem[] = []
): CollectionStorageState {
  const name = normalizeCollectionName(collection.name);
  if (
    !name ||
    hasCollectionName(state, name) ||
    state.collections.some((current) => current.id === collection.id)
  ) {
    return state;
  }

  return {
    ...state,
    activeCollectionId: collection.id,
    collections: [...state.collections, { id: collection.id, name, items: sanitizeItems(items) }],
  };
}

export function renameCollection(
  state: CollectionStorageState,
  collectionId: string,
  requestedName: string
): CollectionStorageState {
  const name = normalizeCollectionName(requestedName);
  if (
    !name ||
    hasCollectionName(state, name, collectionId) ||
    !state.collections.some((collection) => collection.id === collectionId)
  ) {
    return state;
  }

  return {
    ...state,
    collections: state.collections.map((collection) =>
      collection.id === collectionId ? { ...collection, name } : collection
    ),
  };
}

export function duplicateCollection(
  state: CollectionStorageState,
  sourceCollectionId: string,
  collection: Pick<NamedCollection, 'id' | 'name'>
): CollectionStorageState {
  const sourceCollection = state.collections.find((current) => current.id === sourceCollectionId);
  const name = normalizeCollectionName(collection.name);
  if (
    !sourceCollection ||
    !name ||
    hasCollectionName(state, name) ||
    state.collections.some((current) => current.id === collection.id)
  ) {
    return state;
  }

  return {
    ...state,
    activeCollectionId: collection.id,
    collections: [
      ...state.collections,
      {
        id: collection.id,
        name,
        items: sourceCollection.items.map((item) => ({ ...item })),
      },
    ],
  };
}

export function deleteCollection(
  state: CollectionStorageState,
  collectionId: string
): CollectionStorageState {
  if (
    state.collections.length <= 1 ||
    !state.collections.some((collection) => collection.id === collectionId)
  ) {
    return state;
  }

  const collections = state.collections.filter((collection) => collection.id !== collectionId);

  return {
    ...state,
    activeCollectionId:
      state.activeCollectionId === collectionId ? collections[0].id : state.activeCollectionId,
    collections,
  };
}

export function setActiveCollection(
  state: CollectionStorageState,
  collectionId: string
): CollectionStorageState {
  if (
    state.activeCollectionId === collectionId ||
    !state.collections.some((collection) => collection.id === collectionId)
  ) {
    return state;
  }

  return {
    ...state,
    activeCollectionId: collectionId,
  };
}

function isUntouched({ collections }: CollectionStorageState): boolean {
  const [{ id, name, items }] = collections;
  return (
    collections.length === 1 &&
    id === DEFAULT_COLLECTION_ID &&
    name === DEFAULT_COLLECTION_NAME &&
    items.length === 0
  );
}

/** Stores the collections, or nothing while the visitor has only the empty default. */
export function saveCollectionStorage(storage: StorageWriter, state: CollectionStorageState): void {
  try {
    if (isUntouched(state)) {
      storage.removeItem(COLLECTION_STORAGE_KEY);
      storage.removeItem(LEGACY_COLLECTION_STORAGE_KEY);
      return;
    }
    storage.setItem(COLLECTION_STORAGE_KEY, JSON.stringify(state));
    // The versioned write landed, so a legacy key read at load has been carried over.
    storage.removeItem(LEGACY_COLLECTION_STORAGE_KEY);
  } catch {
    // Ignore storage errors so collection actions still work for this tab.
  }
}
