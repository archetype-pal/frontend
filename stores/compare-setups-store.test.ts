import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useCompareSetupsStore } from './compare-setups-store';
import type { CompareItem } from './compare-store';

function item(itemPartId: number): CompareItem {
  return { itemPartId, displayLabel: `Manuscript ${itemPartId}`, shelfmark: `MS ${itemPartId}` };
}

beforeEach(() => {
  useCompareSetupsStore.setState({ setups: [] });
  localStorage.clear();
});

describe('useCompareSetupsStore', () => {
  it('creates a setup with trimmed name and only the selected manuscripts’ views', () => {
    const setup = useCompareSetupsStore.getState().create('  Charters  ', [item(1), item(2)], {
      1: { canvasImageId: 9 },
      7: { canvasImageId: 3 },
    });

    expect(setup.name).toBe('Charters');
    expect(setup.items.map((i) => i.itemPartId)).toEqual([1, 2]);
    expect(setup.views).toEqual({ 1: { canvasImageId: 9 } });
    expect(useCompareSetupsStore.getState().setups).toEqual([setup]);
  });

  it('updates an existing setup and reports a missing one', () => {
    const setup = useCompareSetupsStore.getState().create('A', [item(1)], {});
    expect(
      useCompareSetupsStore.getState().update(setup.id, [item(2)], { 2: { canvasImageId: 5 } })
    ).toBe(true);
    const [updated] = useCompareSetupsStore.getState().setups;
    expect(updated.items.map((i) => i.itemPartId)).toEqual([2]);
    expect(updated.views).toEqual({ 2: { canvasImageId: 5 } });
    expect(updated.createdAt).toBe(setup.createdAt);

    expect(useCompareSetupsStore.getState().update('missing', [item(3)], {})).toBe(false);
  });

  it('renames, ignoring a blank name', () => {
    const setup = useCompareSetupsStore.getState().create('A', [item(1)], {});
    useCompareSetupsStore.getState().rename(setup.id, '   ');
    expect(useCompareSetupsStore.getState().setups[0].name).toBe('A');
    useCompareSetupsStore.getState().rename(setup.id, 'B');
    expect(useCompareSetupsStore.getState().setups[0].name).toBe('B');
  });

  it('removes a setup and restores it on undo, once', () => {
    const setup = useCompareSetupsStore.getState().create('A', [item(1)], {});
    useCompareSetupsStore.getState().remove(setup.id);
    expect(useCompareSetupsStore.getState().setups).toEqual([]);

    useCompareSetupsStore.getState().restore(setup);
    useCompareSetupsStore.getState().restore(setup);
    expect(useCompareSetupsStore.getState().setups).toEqual([setup]);
  });

  it('persists to localStorage', () => {
    useCompareSetupsStore.getState().create('A', [item(1)], {});
    const stored = JSON.parse(localStorage.getItem('compare-setups') ?? 'null');
    expect(stored.state.setups).toHaveLength(1);
  });
});

describe('useCompareSetupsStore hydration', () => {
  it('reads localStorage only on rehydrate() and drops malformed setups', async () => {
    const valid = {
      id: 'compare-1',
      name: 'Kept',
      items: [item(1), { itemPartId: 'bad' }],
      views: { 1: { canvasImageId: 2 }, 5: 'bad' },
      createdAt: '2026-11-01T00:00:00.000Z',
      updatedAt: '2026-11-02T00:00:00.000Z',
    };
    localStorage.setItem(
      'compare-setups',
      JSON.stringify({
        state: {
          setups: [
            valid,
            { id: 'no-name' },
            { ...valid, id: 'empty', items: [] },
            { ...valid, updatedAt: 'soon' },
            'junk',
          ],
        },
        version: 1,
      })
    );
    vi.resetModules();
    const fresh = await import('./compare-setups-store');

    expect(fresh.useCompareSetupsStore.getState().setups).toEqual([]);

    await fresh.useCompareSetupsStore.persist.rehydrate();
    expect(fresh.useCompareSetupsStore.getState().setups).toEqual([
      { ...valid, items: [item(1)], views: { 1: { canvasImageId: 2 } } },
    ]);
  });
});
