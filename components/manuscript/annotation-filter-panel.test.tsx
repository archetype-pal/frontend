import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { AnnotationFilterPanel } from './annotation-filter-panel';

it.each([
  ['a visitor', false],
  ['someone who sees editorial boxes', true],
])('tells %s what the box colours mean', (_, editorial) => {
  const noop = vi.fn();
  render(
    <AnnotationFilterPanel
      isOpen
      maxHeight="80vh"
      transform=""
      annotationsEnabled
      onToggleAnnotations={noop}
      allographs={[]}
      hands={[]}
      selectedAllographIds={[]}
      selectedHandIds={[]}
      showEditorialToggle={editorial}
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
    'Selected',
    ...(editorial ? ['Editorial'] : []),
  ]);
});
