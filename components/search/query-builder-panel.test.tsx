import * as React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { createEmptyQueryGroup, type QueryGroup } from '@/lib/search-query';
import type { ResultType } from '@/lib/search-types';
import { QueryBuilderPanel } from './query-builder-panel';

vi.mock('@/contexts/model-labels-context', () => import('@/test/mocks/model-labels-context'));

function Harness({ resultType }: { resultType: ResultType }) {
  const [root, setRoot] = React.useState<QueryGroup>(createEmptyQueryGroup('AND'));
  return <QueryBuilderPanel resultType={resultType} queryRoot={root} onQueryRootChange={setRoot} />;
}

/** Opens the nth dropdown and returns its options, picking one when named. */
function choose(index: number, pick?: string): string[] {
  fireEvent.keyDown(screen.getAllByRole('combobox')[index], { key: 'Enter' });
  const options = within(screen.getByRole('listbox')).getAllByRole('option');
  const names = options.map((option) => option.textContent ?? '');
  const target = options.find((option) => option.textContent === pick) ?? options[0];
  fireEvent.keyDown(target, { key: 'Enter' });
  return names;
}

function addCondition(resultType: ResultType, field: string): string[] {
  render(<Harness resultType={resultType} />);
  fireEvent.click(screen.getByRole('button', { name: /condition/i }));
  choose(0, field);
  return choose(1);
}

describe('QueryBuilderPanel', () => {
  it('compares years, not the date label', () => {
    expect(addCondition('graphs', 'Hand Date (earliest)')).toContain('between');
  });

  it('offers only "contains" on the text itself', () => {
    expect(addCondition('texts', 'Content')).toEqual(['contains the words']);
  });

  it('offers "starts with" but not "contains" on a field the keyword does not search', () => {
    const operators = addCondition('manuscripts', 'Format');
    expect(operators).toContain('starts with');
    expect(operators).not.toContain('contains the words');
  });
});
