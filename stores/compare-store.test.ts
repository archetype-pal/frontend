import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useCompareStore, MAX_COMPARE_ITEMS, type CompareItem } from './compare-store';

function item(itemPartId: number): CompareItem {
  return { itemPartId, displayLabel: `Manuscript ${itemPartId}` };
}

beforeEach(() => {
  useCompareStore.setState({ items: [], views: {}, activeSetupId: null, viewRevision: 0 });
  sessionStorage.clear();
});

describe('useCompareStore', () => {
  it('starts empty', () => {
    expect(useCompareStore.getState().items).toEqual([]);
  });

  it('adds an item and reports it as staged', () => {
    const added = useCompareStore.getState().addItem(item(1));
    expect(added).toBe(true);
    expect(useCompareStore.getState().isInCompare(1)).toBe(true);
    expect(useCompareStore.getState().items).toHaveLength(1);
  });

  it('refuses a duplicate item', () => {
    useCompareStore.getState().addItem(item(1));
    const added = useCompareStore.getState().addItem(item(1));
    expect(added).toBe(false);
    expect(useCompareStore.getState().items).toHaveLength(1);
  });

  it(`caps the selection at ${MAX_COMPARE_ITEMS} items`, () => {
    for (let i = 0; i < MAX_COMPARE_ITEMS; i++) {
      expect(useCompareStore.getState().addItem(item(i))).toBe(true);
    }
    const overCap = useCompareStore.getState().addItem(item(999));
    expect(overCap).toBe(false);
    expect(useCompareStore.getState().items).toHaveLength(MAX_COMPARE_ITEMS);
  });

  it('removes an item', () => {
    useCompareStore.getState().addItem(item(1));
    useCompareStore.getState().addItem(item(2));
    useCompareStore.getState().removeItem(1);
    expect(useCompareStore.getState().items.map((i) => i.itemPartId)).toEqual([2]);
  });

  it('clears every item', () => {
    useCompareStore.getState().addItem(item(1));
    useCompareStore.getState().addItem(item(2));
    useCompareStore.getState().clear();
    expect(useCompareStore.getState().items).toEqual([]);
  });
});

describe('useCompareStore views and saved setups', () => {
  it('forgets a removed manuscript’s view', () => {
    useCompareStore.getState().addItem(item(1));
    useCompareStore.getState().addItem(item(2));
    useCompareStore.getState().setViews({ 1: { canvasImageId: 5 }, 2: { canvasImageId: 6 } });
    useCompareStore.getState().removeItem(1);
    expect(useCompareStore.getState().views).toEqual({ 2: { canvasImageId: 6 } });
  });

  it('leaves the saved comparison once its last manuscript is removed', () => {
    const { replaceSelection, removeItem } = useCompareStore.getState();
    replaceSelection([item(1), item(2)], {}, 'saved');

    removeItem(1);
    expect(useCompareStore.getState().activeSetupId).toBe('saved');
    removeItem(2);
    expect(useCompareStore.getState().activeSetupId).toBeNull();
  });

  it('clears the views and the active setup with the items', () => {
    useCompareStore.getState().replaceSelection([item(1)], { 1: { canvasImageId: 5 } }, 'setup-1');
    useCompareStore.getState().clear();
    expect(useCompareStore.getState()).toMatchObject({ items: [], views: {}, activeSetupId: null });
  });

  it('replaces the selection, caps it, drops stray views and bumps the revision', () => {
    const items = Array.from({ length: MAX_COMPARE_ITEMS + 1 }, (_, i) => item(i + 1));
    useCompareStore
      .getState()
      .replaceSelection(items, { 1: { canvasImageId: 5 }, 99: { canvasImageId: 6 } }, 'setup-1');

    const state = useCompareStore.getState();
    expect(state.items).toHaveLength(MAX_COMPARE_ITEMS);
    expect(state.views).toEqual({ 1: { canvasImageId: 5 } });
    expect(state.activeSetupId).toBe('setup-1');
    expect(state.viewRevision).toBe(1);
  });

  it('records views without bumping the revision', () => {
    useCompareStore.getState().setViews({ 1: { canvasImageId: 5 } });
    expect(useCompareStore.getState().viewRevision).toBe(0);
  });
});

describe('useCompareStore hydration', () => {
  it('does not read sessionStorage at import time, only on explicit rehydrate()', async () => {
    sessionStorage.setItem(
      'compare-selection',
      JSON.stringify({ state: { items: [item(7)] }, version: 0 })
    );
    vi.resetModules();
    const fresh = await import('./compare-store');

    // Server markup is rendered from an empty store; the client's first render
    // has to match it (see CompareStoreHydrator).
    expect(fresh.useCompareStore.getState().items).toEqual([]);

    await fresh.useCompareStore.persist.rehydrate();
    expect(fresh.useCompareStore.getState().items.map((i) => i.itemPartId)).toEqual([7]);
  });

  it('restores views and the active setup, dropping malformed views', async () => {
    sessionStorage.setItem(
      'compare-selection',
      JSON.stringify({
        state: {
          items: [item(7)],
          views: { 7: { canvasImageId: 3 }, 8: { canvasImageId: 'x' } },
          activeSetupId: 'setup-1',
        },
        version: 0,
      })
    );
    vi.resetModules();
    const fresh = await import('./compare-store');
    await fresh.useCompareStore.persist.rehydrate();

    expect(fresh.useCompareStore.getState()).toMatchObject({
      views: { 7: { canvasImageId: 3 } },
      activeSetupId: 'setup-1',
    });
  });
});
