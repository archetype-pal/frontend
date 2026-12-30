/** @vitest-environment jsdom */
import { fireEvent, screen } from '@testing-library/react';
import { beforeAll, expect, it, vi } from 'vitest';

import { renderWithQueryClient } from '@/test/render';

vi.mock('@/contexts/auth-context', () => import('@/test/mocks/auth-context'));
vi.mock('@/hooks/backoffice/use-lookups', () => ({
  useCharacterTypes: () => ({
    data: [
      { value: 'Accent', label: 'Accent' },
      { value: 'Rune', label: 'Rune' },
    ],
  }),
}));
vi.mock('@/services/backoffice/symbols', () => ({
  getCharacter: async (id: number) => ({
    id,
    name: 'a',
    type: id === 2 ? 'character-sequence' : 'Accent',
    allographs: [],
  }),
  updateCharacterStructure: vi.fn(),
  deleteCharacter: vi.fn(),
}));
vi.mock('./component-manager', () => ({ ComponentManager: () => null }));
vi.mock('./feature-manager', () => ({ FeatureManager: () => null }));
vi.mock('./position-manager', () => ({ PositionManager: () => null }));

import { CharacterDetail } from './character-detail';
import { SymbolTreeSidebar } from './symbol-tree-sidebar';

beforeAll(() => {
  Element.prototype.scrollIntoView = vi.fn();
});

async function openedOptions() {
  fireEvent.keyDown(await screen.findByRole('combobox'), { key: 'Enter' });
  return screen.getAllByRole('option').map((option) => option.textContent);
}

it('offers the configured types for a character', async () => {
  renderWithQueryClient(
    <CharacterDetail characterId={1} allComponents={[]} allFeatures={[]} onDeleted={vi.fn()} />
  );

  expect((await openedOptions()).slice(1)).toEqual(['Accent', 'Rune']);
});

it('still shows and offers a stored type that is not configured', async () => {
  renderWithQueryClient(
    <CharacterDetail characterId={2} allComponents={[]} allFeatures={[]} onDeleted={vi.fn()} />
  );

  expect((await screen.findByRole('combobox')).textContent).toBe('character-sequence');
  expect((await openedOptions()).slice(1)).toEqual(['Accent', 'Rune', 'character-sequence']);
});

it('offers the configured types as a filter', async () => {
  renderWithQueryClient(
    <SymbolTreeSidebar
      characters={[]}
      components={[]}
      features={[]}
      positions={[]}
      selectedId={null}
      onSelect={vi.fn()}
      onCreateCharacter={vi.fn()}
    />
  );

  expect((await openedOptions()).slice(2)).toEqual(['Accent', 'Rune']);
});
