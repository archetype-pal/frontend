import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { ViewerApi } from '@/components/manuscript/manuscript-annotorious';
import { makeAnnotation } from '@/test/annotation-fixtures';
import type { Allograph } from '@/types/allographs';

import { useViewerHighlights } from './use-viewer-highlights';

const allograph = { id: 10, name: 'a' } as Allograph;
const saved = makeAnnotation('db:1', { annotationType: 'image', allographId: allograph.id });
const unsaved = makeAnnotation('#new-box', {
  annotationType: 'public',
  allographId: allograph.id,
});
const a9sSnapshot = [saved, unsaved];

function setup(chosen: { filteredAllograph?: Allograph; hoveredAllograph?: Allograph }) {
  const highlightAnnotations = vi.fn();
  const { result } = renderHook(() =>
    useViewerHighlights({
      a9sSnapshot,
      filteredAllograph: chosen.filteredAllograph,
      hoveredAllograph: chosen.hoveredAllograph,
      selectedHand: undefined,
      popupAnnotationId: undefined,
      hoveredAnnotationId: null,
      selectedRegionGraphId: null,
      osdReady: true,
      viewerApiRef: { current: { highlightAnnotations } as unknown as ViewerApi },
    })
  );
  return { highlightAnnotations, counted: result.current.filteredA9s };
}

describe('useViewerHighlights', () => {
  it.each([
    ['chosen in the header', { filteredAllograph: allograph }],
    ['pointed at in the list', { hoveredAllograph: allograph }],
  ])('highlights only the saved boxes of an allograph %s, but counts them all', (_, chosen) => {
    const { highlightAnnotations, counted } = setup(chosen);

    expect(highlightAnnotations).toHaveBeenLastCalledWith([saved.id]);
    expect(counted).toEqual([saved, unsaved]);
  });
});
