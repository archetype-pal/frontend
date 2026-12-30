import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useAnnotationViewerSettings } from './use-annotation-viewer-settings';
import { useResizableTextPanel } from './use-resizable-text-panel';
import { useTextCardSplit } from './use-text-card-split';

const PANEL = {
  storageKey: 'viewerTextPanelSize',
  defaultWidth: 400,
  defaultHeight: 300,
  minWidth: 200,
  maxWidth: 800,
  minHeight: 100,
  maxHeight: 600,
};

const keyDown = (key: string) =>
  ({
    key,
    preventDefault() {},
    stopPropagation() {},
  }) as unknown as React.KeyboardEvent<HTMLElement>;

function openViewer() {
  return renderHook(() => ({
    settings: useAnnotationViewerSettings(),
    panel: useResizableTextPanel('right', PANEL),
    split: useTextCardSplit('row'),
  }));
}

afterEach(() => window.localStorage.clear());

describe('what the viewer stores', () => {
  it('stores nothing when it opens, and clears defaults an earlier visit stored', async () => {
    window.localStorage.setItem('viewerTextCardSplit', JSON.stringify({ row: 0.5, column: 0.5 }));

    openViewer();

    await waitFor(() => expect(window.localStorage).toHaveLength(0));
  });

  it('stores each setting once it is changed, and restores it', () => {
    const { result, unmount } = openViewer();

    act(() => result.current.settings.handleSetViewMode('both'));
    act(() => result.current.panel.bindSplitter.onKeyDown(keyDown('ArrowLeft')));
    act(() => result.current.split.bindSplitter.onKeyDown(keyDown('ArrowRight')));
    expect(window.localStorage).toHaveLength(3);
    const { size } = result.current.panel;
    unmount();

    const { result: next } = openViewer();
    expect(next.current.settings.viewerSettings.viewMode).toBe('both');
    expect(next.current.panel.size).toBe(size);
    expect(next.current.split.ratio).toBeCloseTo(0.54);
  });
});
