import { act, render } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { useCompareSetupsStore } from '@/stores/compare-setups-store';
import { CompareStoreHydrator } from './compare-store-hydrator';

const item = { itemPartId: 1, displayLabel: 'NRS GD55/1' };

afterEach(() => localStorage.clear());

it('keeps the comparisons another tab saves', () => {
  render(<CompareStoreHydrator />);
  const { name } = useCompareSetupsStore.persist.getOptions();
  const { create } = useCompareSetupsStore.getState();
  const names = () => useCompareSetupsStore.getState().setups.map((setup) => setup.name);

  act(() => void create('Here', [item], {}));
  const stored = JSON.parse(localStorage.getItem(name!)!);
  const other = { ...stored.state.setups[0], id: 'other', name: 'Other tab' };
  stored.state.setups.push(other);
  localStorage.setItem(name!, JSON.stringify(stored));
  act(() => void window.dispatchEvent(new StorageEvent('storage', { key: name })));
  expect(names()).toEqual(['Here', 'Other tab']);

  act(() => void create('Here again', [item], {}));
  expect(JSON.parse(localStorage.getItem(name!)!).state.setups).toHaveLength(3);
});
