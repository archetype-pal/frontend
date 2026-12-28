import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CollectionProvider, useCollection, type CollectionItem } from './collection-context';
import {
  COLLECTION_STORAGE_KEY,
  COLLECTION_STORAGE_VERSION,
  getAvailableCollectionName,
  LEGACY_COLLECTION_STORAGE_KEY,
} from '@/lib/collection-storage';

const editorialItem: CollectionItem = {
  id: 42,
  type: 'graph',
  annotation_type: 'editorial',
  item_part: 3,
  item_image: 7,
  image_iiif: 'https://example.test/iiif/7/info.json',
  coordinates: '{"type":"Feature"}',
  shelfmark: 'NRS GD55/6',
  locus: 'face',
};

function Harness() {
  const {
    items,
    collections,
    activeCollection,
    addItem,
    removeItems,
    createCollection,
    renameActiveCollection,
    duplicateActiveCollection,
    deleteActiveCollection,
    switchCollection,
    isInCollection,
  } = useCollection();

  return (
    <div>
      <output data-testid="count">{items.length}</output>
      <output data-testid="collection-count">{collections.length}</output>
      <output data-testid="active-collection">{activeCollection.name}</output>
      <output data-testid="collection-names">
        {collections.map((collection) => collection.name).join(',')}
      </output>
      <output data-testid="is-editorial-collected">
        {String(isInCollection(editorialItem.id, 'graph'))}
      </output>
      <button type="button" onClick={() => addItem(editorialItem)}>
        Add editorial annotation
      </button>
      <button type="button" onClick={() => removeItems([editorialItem])}>
        Remove selected items
      </button>
      <button type="button" onClick={() => createCollection('Research')}>
        Create research collection
      </button>
      <button type="button" onClick={() => createCollection('Page annotations', [editorialItem])}>
        Create populated collection
      </button>
      <button type="button" onClick={() => switchCollection('default')}>
        Switch to default collection
      </button>
      <button type="button" onClick={() => renameActiveCollection('Archive')}>
        Rename active collection
      </button>
      <button type="button" onClick={() => duplicateActiveCollection('Archive copy')}>
        Duplicate active collection
      </button>
      <button type="button" onClick={() => deleteActiveCollection()}>
        Delete active collection
      </button>
    </div>
  );
}

function renderHarness() {
  return render(
    <CollectionProvider>
      <Harness />
    </CollectionProvider>
  );
}

function createStorageStub(): Storage {
  let store: Record<string, string> = {};

  return {
    get length() {
      return Object.keys(store).length;
    },
    clear: vi.fn(() => {
      store = {};
    }),
    getItem: vi.fn((key: string) => store[key] ?? null),
    key: vi.fn((index: number) => Object.keys(store)[index] ?? null),
    removeItem: vi.fn((key: string) => {
      delete store[key];
    }),
    setItem: vi.fn((key: string, value: string) => {
      store[key] = String(value);
    }),
  };
}

describe('CollectionProvider', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createStorageStub());
  });

  it("imports a browser's pre-versioned collection once, then removes the old key", async () => {
    localStorage.setItem(LEGACY_COLLECTION_STORAGE_KEY, JSON.stringify([editorialItem]));

    renderHarness();

    await waitFor(() => expect(screen.getByTestId('count').textContent).toBe('1'));
    expect(screen.getByTestId('is-editorial-collected').textContent).toBe('true');
    // The provider persists to the new storage key in a post-hydration effect
    // that can trail the count update, so wait for the write before asserting.
    await waitFor(() =>
      expect(JSON.parse(localStorage.getItem(COLLECTION_STORAGE_KEY) ?? '{}')).toMatchObject({
        version: COLLECTION_STORAGE_VERSION,
        activeCollectionId: 'default',
        collections: [{ id: 'default', name: 'Collection', items: [editorialItem] }],
      })
    );
    expect(localStorage.getItem(LEGACY_COLLECTION_STORAGE_KEY)).toBeNull();
  });

  it('stores nothing until the visitor collects something', async () => {
    const untouched = { id: 'default', name: 'Collection', items: [] };
    localStorage.setItem(
      COLLECTION_STORAGE_KEY,
      JSON.stringify({
        version: COLLECTION_STORAGE_VERSION,
        activeCollectionId: 'default',
        collections: [untouched],
      })
    );

    renderHarness();

    // Also clears the blank collection an earlier visit stored.
    await waitFor(() => expect(localStorage).toHaveLength(0));
  });

  describe('with a second tab open', () => {
    const other = { ...editorialItem, id: 99 };
    const collection = (id: string, name: string, items: CollectionItem[] = []) => ({
      id,
      name,
      items,
    });

    function otherTabStores(
      activeCollectionId: string,
      collections: ReturnType<typeof collection>[]
    ) {
      localStorage.setItem(
        COLLECTION_STORAGE_KEY,
        JSON.stringify({ version: COLLECTION_STORAGE_VERSION, activeCollectionId, collections })
      );
      vi.mocked(localStorage.setItem).mockClear();
      vi.mocked(localStorage.removeItem).mockClear();
      act(() => {
        window.dispatchEvent(new StorageEvent('storage', { key: COLLECTION_STORAGE_KEY }));
      });
    }

    it('takes over what the other tab stores, without storing it again', async () => {
      renderHarness();
      await waitFor(() => expect(localStorage.removeItem).toHaveBeenCalled());

      otherTabStores('default', [collection('default', 'Collection', [other])]);
      expect(screen.getByTestId('count').textContent).toBe('1');
      expect(localStorage.setItem).not.toHaveBeenCalled();
      expect(localStorage.removeItem).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole('button', { name: 'Add editorial annotation' }));
      await waitFor(() => expect(screen.getByTestId('count').textContent).toBe('2'));
      const stored = JSON.parse(localStorage.getItem(COLLECTION_STORAGE_KEY)!);
      expect(stored.collections[0].items.map((item: CollectionItem) => item.id)).toEqual([99, 42]);
    });

    it('stays on its own collection until the other tab deletes it', async () => {
      renderHarness();
      await waitFor(() => expect(localStorage.removeItem).toHaveBeenCalled());
      const active = () => screen.getByTestId('active-collection').textContent;

      otherTabStores('b', [collection('default', 'Collection'), collection('b', 'Research')]);
      expect(active()).toBe('Collection');

      otherTabStores('b', [collection('b', 'Research')]);
      expect(active()).toBe('Research');
    });
  });

  it('allows adding editorial annotation items', async () => {
    renderHarness();

    await waitFor(() => expect(localStorage.removeItem).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: 'Add editorial annotation' }));

    await waitFor(() => expect(screen.getByTestId('count').textContent).toBe('1'));
    expect(screen.getByTestId('is-editorial-collected').textContent).toBe('true');
    expect(localStorage.getItem(COLLECTION_STORAGE_KEY)).toContain('"annotation_type":"editorial"');
    // Only the versioned key is written; nothing mirrors the items to the old one.
    expect(localStorage.getItem(LEGACY_COLLECTION_STORAGE_KEY)).toBeNull();
  });

  it('removes multiple selected items in one collection update', async () => {
    renderHarness();

    await waitFor(() => expect(localStorage.removeItem).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: 'Add editorial annotation' }));
    await waitFor(() => expect(screen.getByTestId('count').textContent).toBe('1'));

    fireEvent.click(screen.getByRole('button', { name: 'Remove selected items' }));

    await waitFor(() => expect(screen.getByTestId('count').textContent).toBe('0'));
    expect(screen.getByTestId('is-editorial-collected').textContent).toBe('false');
  });

  it('hydrates the active collection from versioned storage and ignores the old key', async () => {
    localStorage.setItem(
      COLLECTION_STORAGE_KEY,
      JSON.stringify({
        version: COLLECTION_STORAGE_VERSION,
        activeCollectionId: 'research',
        collections: [
          { id: 'default', name: 'Collection', items: [] },
          { id: 'research', name: 'Research', items: [editorialItem] },
        ],
      })
    );

    localStorage.setItem(LEGACY_COLLECTION_STORAGE_KEY, JSON.stringify([]));

    renderHarness();

    await waitFor(() => expect(screen.getByTestId('count').textContent).toBe('1'));
    expect(screen.getByTestId('is-editorial-collected').textContent).toBe('true');
    await waitFor(() => expect(localStorage.getItem(LEGACY_COLLECTION_STORAGE_KEY)).toBeNull());
  });

  it('replaces stored data it cannot read with a working default', async () => {
    localStorage.setItem(
      COLLECTION_STORAGE_KEY,
      JSON.stringify({ version: COLLECTION_STORAGE_VERSION + 1, collections: 'not a list' })
    );

    renderHarness();

    await waitFor(() => expect(localStorage.getItem(COLLECTION_STORAGE_KEY)).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'Add editorial annotation' }));
    await waitFor(() => expect(screen.getByTestId('count').textContent).toBe('1'));
  });

  it('creates, activates, and switches between named collections', async () => {
    renderHarness();

    await waitFor(() => expect(localStorage.removeItem).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: 'Add editorial annotation' }));
    await waitFor(() => expect(screen.getByTestId('count').textContent).toBe('1'));

    fireEvent.click(screen.getByRole('button', { name: 'Create research collection' }));
    await waitFor(() =>
      expect(screen.getByTestId('active-collection').textContent).toBe('Research')
    );
    expect(screen.getByTestId('collection-count').textContent).toBe('2');
    expect(screen.getByTestId('count').textContent).toBe('0');

    fireEvent.click(screen.getByRole('button', { name: 'Switch to default collection' }));
    await waitFor(() =>
      expect(screen.getByTestId('active-collection').textContent).toBe('Collection')
    );
    expect(screen.getByTestId('count').textContent).toBe('1');
  });

  it('creates a named collection populated with initial items', async () => {
    renderHarness();

    await waitFor(() => expect(localStorage.removeItem).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: 'Create populated collection' }));

    await waitFor(() =>
      expect(screen.getByTestId('active-collection').textContent).toBe('Page annotations')
    );
    expect(screen.getByTestId('count').textContent).toBe('1');
    expect(screen.getByTestId('is-editorial-collected').textContent).toBe('true');
  });

  it('renames, duplicates, and deletes collections while preserving copied items', async () => {
    renderHarness();

    await waitFor(() => expect(localStorage.removeItem).toHaveBeenCalled());
    fireEvent.click(screen.getByRole('button', { name: 'Add editorial annotation' }));
    await waitFor(() => expect(screen.getByTestId('count').textContent).toBe('1'));

    fireEvent.click(screen.getByRole('button', { name: 'Rename active collection' }));
    await waitFor(() =>
      expect(screen.getByTestId('active-collection').textContent).toBe('Archive')
    );

    fireEvent.click(screen.getByRole('button', { name: 'Duplicate active collection' }));
    await waitFor(() =>
      expect(screen.getByTestId('active-collection').textContent).toBe('Archive copy')
    );
    expect(screen.getByTestId('collection-count').textContent).toBe('2');
    expect(screen.getByTestId('count').textContent).toBe('1');

    fireEvent.click(screen.getByRole('button', { name: 'Delete active collection' }));
    await waitFor(() =>
      expect(screen.getByTestId('active-collection').textContent).toBe('Archive')
    );
    expect(screen.getByTestId('collection-count').textContent).toBe('1');
    expect(screen.getByTestId('count').textContent).toBe('1');

    fireEvent.click(screen.getByRole('button', { name: 'Delete active collection' }));
    expect(screen.getByTestId('collection-count').textContent).toBe('1');
    expect(screen.getByTestId('collection-names').textContent).toBe('Archive');
  });
});

describe('getAvailableCollectionName', () => {
  it('adds a numeric suffix without exceeding the collection name limit', () => {
    const existing = [{ name: 'Research' }, { name: 'Research (2)' }];

    expect(getAvailableCollectionName(existing, 'Research')).toBe('Research (3)');
    expect(getAvailableCollectionName([{ name: 'Collection' }], ' Collection ')).toBe(
      'Collection (2)'
    );
  });
});
