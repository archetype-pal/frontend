import { act, render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { MiradorViewer, readWindowViews } from './mirador-viewer';

const mocks = vi.hoisted(() => ({
  unmount: vi.fn(),
  viewer: vi.fn(),
}));

const A = 'https://api.example/api/v1/iiif/item-parts/1/manifest';
const B = 'https://api.example/api/v1/iiif/item-parts/2/manifest';

/** A stand-in for Mirador's Redux store whose state the test can change. */
function fakeStore(initial: object) {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    dispatch: vi.fn(),
    getState: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    set(next: object) {
      state = next;
      listeners.forEach((listener) => listener());
    },
  };
}

vi.mock('mirador', () => ({
  default: { viewer: mocks.viewer },
}));

describe('MiradorViewer', () => {
  beforeEach(() => {
    mocks.viewer.mockReset().mockImplementation(() => ({ store: {}, unmount: mocks.unmount }));
    mocks.unmount.mockReset();
  });

  it('boots Mirador into its container with one window per manifest', async () => {
    const { container } = render(
      <MiradorViewer manifestUrls={['https://a/manifest', 'https://b/manifest']} language="fr" />
    );

    await waitFor(() => expect(mocks.viewer).toHaveBeenCalledTimes(1));
    const config = mocks.viewer.mock.calls[0][0];
    expect(container.querySelector(`#${config.id}`)).not.toBeNull();
    expect(config.language).toBe('fr');
    expect(config.windows).toEqual([
      { manifestId: 'https://a/manifest' },
      { manifestId: 'https://b/manifest' },
    ]);
  });

  it('unmounts the Mirador root when the component unmounts', async () => {
    const { unmount } = render(<MiradorViewer manifestUrls={['https://a/manifest']} />);
    await waitFor(() => expect(mocks.viewer).toHaveBeenCalledTimes(1));

    unmount();

    expect(mocks.unmount).toHaveBeenCalledTimes(1);
  });

  it('tears down the old instance before rebooting on a manifest change', async () => {
    const { rerender } = render(<MiradorViewer manifestUrls={['https://a/manifest']} />);
    await waitFor(() => expect(mocks.viewer).toHaveBeenCalledTimes(1));

    // Same contents, new array: no reboot.
    rerender(<MiradorViewer manifestUrls={['https://a/manifest']} />);
    expect(mocks.unmount).not.toHaveBeenCalled();

    rerender(<MiradorViewer manifestUrls={['https://a/manifest', 'https://b/manifest']} />);
    await waitFor(() => expect(mocks.viewer).toHaveBeenCalledTimes(2));
    expect(mocks.unmount).toHaveBeenCalledTimes(1);
    expect(mocks.unmount.mock.invocationCallOrder[0]).toBeLessThan(
      mocks.viewer.mock.invocationCallOrder[1]
    );
  });

  it('opens each window on its saved canvas and viewport', async () => {
    render(
      <MiradorViewer
        manifestUrls={[A, B]}
        getInitialViews={() => ({
          [A]: { canvasImageId: 42, viewport: { x: 10, y: 20, zoom: 0.5 } },
          [B]: { viewport: { x: 1, y: 2, zoom: 3 } },
        })}
      />
    );

    await waitFor(() => expect(mocks.viewer).toHaveBeenCalledTimes(1));
    expect(mocks.viewer.mock.calls[0][0].windows).toEqual([
      {
        manifestId: A,
        canvasId: 'https://api.example/api/v1/iiif/canvas/42',
        initialViewerConfig: { x: 10, y: 20, zoom: 0.5 },
      },
      { manifestId: B, initialViewerConfig: { x: 1, y: 2, zoom: 3 } },
    ]);
  });

  it('reports view changes (debounced) and flushes a pending one on teardown', async () => {
    const store = fakeStore({ windows: {}, viewers: {} });
    mocks.viewer.mockImplementation(() => ({ store, unmount: mocks.unmount }));
    const onViewsChange = vi.fn();
    const { unmount } = render(<MiradorViewer manifestUrls={[A]} onViewsChange={onViewsChange} />);
    await waitFor(() => expect(mocks.viewer).toHaveBeenCalledTimes(1));

    store.set({
      windows: { w1: { manifestId: A, canvasId: 'https://api.example/api/v1/iiif/canvas/7' } },
      viewers: { w1: { x: 5, y: 6, zoom: 0.25 } },
    });
    await waitFor(() =>
      expect(onViewsChange).toHaveBeenCalledWith({
        [A]: { canvasImageId: 7, viewport: { x: 5, y: 6, zoom: 0.25 } },
      })
    );

    store.set({
      windows: { w1: { manifestId: A, canvasId: 'https://api.example/api/v1/iiif/canvas/8' } },
      viewers: { w1: null },
    });
    unmount();
    expect(onViewsChange).toHaveBeenLastCalledWith({ [A]: { canvasImageId: 8 } });
  });
});

describe('MiradorViewer viewport restore', () => {
  beforeEach(() => {
    mocks.viewer.mockReset();
    mocks.unmount.mockReset();
  });

  it('puts back the zoom first and the position once the zoom has arrived', async () => {
    const saved = { x: 1500, y: 1100, zoom: 0.001 };
    const windows = { w1: { manifestId: A } };
    const store = fakeStore({ windows, viewers: { w1: saved } });
    // As Mirador's reducer does: what is sent becomes the state before the window moves.
    store.dispatch.mockImplementation(({ payload }: { payload: object }) =>
      store.set({ windows, viewers: { w1: { ...payload } } })
    );
    const reports = (viewer: object) =>
      act(async () => store.set({ windows, viewers: { w1: viewer } }));
    const sent = () => store.dispatch.mock.calls.map(([action]) => action.payload);
    mocks.viewer.mockImplementation(() => ({ store, unmount: mocks.unmount }));
    render(
      <MiradorViewer manifestUrls={[A]} getInitialViews={() => ({ [A]: { viewport: saved } })} />
    );
    await waitFor(() => expect(mocks.viewer).toHaveBeenCalled());

    await reports({ x: 1600, y: 1200, zoom: 0.0002 });
    expect(sent()).toEqual([{ x: 1600, y: 1200, zoom: 0.001 }]);

    await reports({ x: 1600, y: 1200, zoom: 0.001 });
    expect(sent().slice(1)).toEqual([saved]);

    // From here on the reader's own moves stand.
    await reports({ x: 1700, y: 1000, zoom: 0.003 });
    expect(store.dispatch).toHaveBeenCalledTimes(2);
  });
});

describe('readWindowViews', () => {
  it('maps windows back to their manifests and skips unknown ones', () => {
    expect(
      readWindowViews(
        {
          windows: {
            w1: { manifestId: B, canvasId: 'https://api.example/api/v1/iiif/canvas/3' },
            w2: { manifestId: 'https://other/manifest' },
          },
          viewers: { w1: { x: 1, y: 2, zoom: 0 } },
        },
        [A, B]
      )
    ).toEqual({ [B]: { canvasImageId: 3 } });
  });
});
