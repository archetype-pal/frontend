import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { AnnotationFilterPanel } from './annotation-filter-panel';

it('says what the box colours mean', () => {
  const noop = vi.fn();
  render(
    <AnnotationFilterPanel
      isOpen
      transform=""
      annotationsEnabled
      onToggleAnnotations={noop}
      allographs={[]}
      hands={[]}
      selectedAllographIds={[]}
      selectedHandIds={[]}
      showEditorialToggle={false}
      showEditorial={false}
      showPublicAnnotations
      onClose={noop}
      onToggleAllAllographs={noop}
      onToggleAllHands={noop}
      onToggleAllograph={noop}
      onToggleHand={noop}
      onToggleEditorial={noop}
      onTogglePublicAnnotations={noop}
    />
  );
  const key = screen.getByText('Box colours').parentElement!;
  expect([...key.querySelectorAll('li')].map((li) => li.textContent)).toEqual([
    'New, not saved yet',
    'Not described yet',
    'Described: has features',
    'Highlighted: chosen or pointed at in a list',
  ]);
});
