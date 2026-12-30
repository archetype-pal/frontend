'use client';

import * as React from 'react';
import type { MiradorState, MiradorStore, MiradorWindowConfig } from 'mirador';

import {
  canvasIdForManifest,
  canvasImageIdFromCanvasId,
  type CompareWindowView,
} from '@/lib/compare-setup';
import { cn } from '@/lib/utils';

export interface MiradorViewerProps {
  /** IIIF Presentation manifest URLs, one per window, opened side by side. */
  manifestUrls: string[];
  /**
   * Where each window opens, by manifest URL. Called once when Mirador boots
   * (a getter, so a reboot sees views reported just before it); later changes
   * don't move the windows.
   */
  getInitialViews?: () => WindowViews;
  /**
   * Called (debounced, and once more on teardown if an update is pending) with
   * each window's current folio and viewport, by manifest URL, whenever the
   * reader pages, pans or zooms.
   */
  onViewsChange?: (views: WindowViews) => void;
  /** Mirador UI language; one of its bundled locales (`en`, `fr`, `de`, …). */
  language?: string;
  className?: string;
}

/** Window views keyed by manifest URL. */
export type WindowViews = Record<string, CompareWindowView>;

let miradorInstanceCounter = 0;

/** Long enough to coalesce an OSD pan/zoom animation into one update. */
const VIEW_CHANGE_DEBOUNCE_MS = 400;

/** How long a saved viewport waits for its window's first fit before giving up. */
const RESTORE_TIMEOUT_MS = 15_000;

type Viewport = NonNullable<CompareWindowView['viewport']>;

const sameZoom = (zoom: number, saved: number) => Math.abs(zoom - saved) <= saved * 1e-3;

function sameViewport(
  viewer: { x?: number; y?: number; zoom?: number },
  viewport: Viewport
): boolean {
  return (
    Math.round(viewer.x ?? NaN) === Math.round(viewport.x) &&
    Math.round(viewer.y ?? NaN) === Math.round(viewport.y) &&
    sameZoom(viewer.zoom ?? 0, viewport.zoom)
  );
}

/**
 * A saved folio may have been deleted since. Mirador then shows an empty window whose page
 * buttons do nothing, so the window goes to the manuscript's first folio instead.
 */
function leaveMissingFolios(
  store: MiradorStore,
  views: WindowViews | undefined,
  onLeave: (manifestUrl: string) => void
) {
  const unchecked = new Set(Object.keys(views ?? {}));
  const unsubscribe = store.subscribe(() => {
    const { windows = {}, manifests } = store.getState();
    for (const manifestUrl of unchecked) {
      const folios = manifests?.[manifestUrl]?.json?.items;
      const entry = Object.entries(windows).find(([, w]) => w.manifestId === manifestUrl);
      if (!folios?.length || !entry) continue;
      unchecked.delete(manifestUrl);
      const [windowId, { canvasId }] = entry;
      if (!canvasId || folios.some((folio) => folio.id === canvasId)) continue;
      onLeave(manifestUrl);
      const first = folios[0].id;
      queueMicrotask(() =>
        store.dispatch({
          type: 'mirador/SET_CANVAS',
          windowId,
          canvasId: first,
          visibleCanvases: [first],
        })
      );
    }
  });
  return unsubscribe;
}

/**
 * Puts saved viewports back once Mirador has fitted each image. Mirador copies
 * `initialViewerConfig` into its state when the window is added, but
 * OpenSeadragon then fits the image to the window when it opens and reports
 * that as the window's viewport, so the saved one is lost.
 *
 * It goes back in two steps, the zoom and then the position. Sent together,
 * Mirador animates a pan to the position and a zoom around that same point,
 * and the two add up: the window lands further out each time it is reopened.
 *
 * A window is left alone from the moment the reader acts in it.
 */
function restoreViewportsAfterFit(
  store: MiradorStore,
  container: HTMLElement | null,
  viewports: Map<string, Viewport>
) {
  const pending = new Map(viewports);
  // What a window was last given, to tell it from what the window itself reports.
  const given = new Map<string, unknown>();
  let writing = false;

  const giveUp = setTimeout(() => pending.clear(), RESTORE_TIMEOUT_MS);
  const unsubscribe = store.subscribe(() => {
    if (writing || pending.size === 0) return;
    const state = store.getState();
    for (const [manifestUrl, viewport] of pending) {
      const windowId = Object.entries(state.windows ?? {}).find(
        ([, window]) => window.manifestId === manifestUrl
      )?.[0];
      const viewer = windowId ? state.viewers?.[windowId] : undefined;
      if (!windowId || viewer?.zoom == null) continue;
      // The window opens holding the saved viewport itself.
      if (!given.has(manifestUrl) && sameViewport(viewer, viewport)) given.set(manifestUrl, viewer);
      if (viewer === given.get(manifestUrl)) continue;

      const zoomed = sameZoom(viewer.zoom, viewport.zoom);
      if (zoomed) pending.delete(manifestUrl);
      if (sameViewport(viewer, viewport)) continue;
      const payload = zoomed ? { ...viewport } : { x: viewer.x, y: viewer.y, zoom: viewport.zoom };
      given.set(manifestUrl, viewer);
      // Not from inside the listener: let Mirador finish the dispatch in flight.
      queueMicrotask(() => {
        writing = true;
        store.dispatch({ type: 'mirador/UPDATE_VIEWPORT', windowId, payload });
        writing = false;
        given.set(manifestUrl, store.getState().viewers?.[windowId]);
      });
    }
  });

  const release = (event: Event) => {
    const windowId = (event.target as Element).closest?.('.mirador-window')?.id;
    const manifestUrl = windowId && store.getState().windows?.[windowId]?.manifestId;
    if (manifestUrl) pending.delete(manifestUrl);
  };
  const acts = ['pointerdown', 'wheel', 'keydown'] as const;
  acts.forEach((type) => container?.addEventListener(type, release, true));

  return {
    /** Whether the window still shows something else than what it is to show. */
    isPending: (manifestUrl: string) => pending.has(manifestUrl),
    leave: (manifestUrl: string) => pending.delete(manifestUrl),
    stop: () => {
      clearTimeout(giveUp);
      unsubscribe();
      acts.forEach((type) => container?.removeEventListener(type, release, true));
    },
  };
}

function windowConfig(
  manifestId: string,
  view: CompareWindowView | undefined
): MiradorWindowConfig {
  const config: MiradorWindowConfig = { manifestId };
  const canvasId =
    view?.canvasImageId !== undefined
      ? canvasIdForManifest(manifestId, view.canvasImageId)
      : undefined;
  if (canvasId) config.canvasId = canvasId;
  if (view?.viewport) config.initialViewerConfig = { ...view.viewport };
  return config;
}

/** Each manifest's window, read back from Mirador's Redux state. */
export function readWindowViews(state: MiradorState, manifestUrls: string[]): WindowViews {
  const windows = Object.entries(state.windows ?? {});
  const views: WindowViews = {};
  for (const manifestUrl of manifestUrls) {
    const entry = windows.find(([, window]) => window.manifestId === manifestUrl);
    if (!entry) continue;
    const [windowId, window] = entry;
    const view: CompareWindowView = {};
    const canvasImageId = canvasImageIdFromCanvasId(window.canvasId);
    if (canvasImageId !== undefined) view.canvasImageId = canvasImageId;
    const viewer = state.viewers?.[windowId];
    if (
      viewer &&
      Number.isFinite(viewer.x) &&
      Number.isFinite(viewer.y) &&
      Number.isFinite(viewer.zoom) &&
      (viewer.zoom as number) > 0
    ) {
      view.viewport = { x: viewer.x as number, y: viewer.y as number, zoom: viewer.zoom as number };
    }
    if (view.canvasImageId !== undefined || view.viewport) views[manifestUrl] = view;
  }
  return views;
}

/**
 * Thin wrapper around Mirador's imperative `Mirador.viewer(config)` API.
 * Mirador manages its own React root + Redux store inside the container div —
 * it isn't a React component itself — so it's booted in an effect rather than
 * rendered directly, and loaded dynamically since it (and its MUI/emotion
 * peers) are heavy and only ever needed on the /compare page.
 */
export function MiradorViewer({
  manifestUrls,
  getInitialViews,
  onViewsChange,
  language,
  className,
}: MiradorViewerProps) {
  const [containerId] = React.useState(() => `mirador-viewer-${++miradorInstanceCounter}`);
  const manifestUrlsKey = manifestUrls.join('|');

  // Read at boot / on change only, so neither belongs in the effect's deps.
  const getInitialViewsRef = React.useRef(getInitialViews);
  const onViewsChangeRef = React.useRef(onViewsChange);
  React.useLayoutEffect(() => {
    getInitialViewsRef.current = getInitialViews;
    onViewsChangeRef.current = onViewsChange;
  });

  React.useEffect(() => {
    let cancelled = false;
    let instance: { unmount(): void } | null = null;
    let unsubscribe: (() => void) | null = null;
    let debounce: ReturnType<typeof setTimeout> | null = null;
    let report: (() => void) | null = null;
    let stopChecking: (() => void) | null = null;
    let restoring: ReturnType<typeof restoreViewportsAfterFit> | null = null;

    import('mirador').then(({ default: Mirador }) => {
      if (cancelled) return;
      const views = getInitialViewsRef.current?.();
      const miradorInstance = Mirador.viewer({
        id: containerId,
        language,
        workspace: { type: 'mosaic', showZoomControls: true },
        window: { allowClose: false, allowMaximize: false, sideBarOpenByDefault: false },
        windows: manifestUrls.map((manifestId) => windowConfig(manifestId, views?.[manifestId])),
      });
      instance = miradorInstance;

      const store = miradorInstance.store;
      if (typeof store?.subscribe !== 'function') return;
      restoring = restoreViewportsAfterFit(
        store,
        document.getElementById(containerId),
        new Map(
          manifestUrls.flatMap((url) => {
            const viewport = views?.[url]?.viewport;
            return viewport ? [[url, viewport] as const] : [];
          })
        )
      );
      stopChecking = leaveMissingFolios(store, views, (url) => restoring?.leave(url));
      let lastReported = '';
      report = () => {
        const current = readWindowViews(
          store.getState(),
          manifestUrls.filter((url) => !restoring?.isPending(url))
        );
        const serialized = JSON.stringify(current);
        if (serialized === lastReported) return;
        lastReported = serialized;
        onViewsChangeRef.current?.(current);
      };
      unsubscribe = store.subscribe(() => {
        if (debounce) clearTimeout(debounce);
        debounce = setTimeout(() => {
          debounce = null;
          report?.();
        }, VIEW_CHANGE_DEBOUNCE_MS);
      });
    });

    return () => {
      cancelled = true;
      // Don't drop the last pan/zoom when the selection changes mid-debounce.
      if (debounce) {
        clearTimeout(debounce);
        report?.();
      }
      unsubscribe?.();
      stopChecking?.();
      restoring?.stop();
      // `Mirador.viewer()` calls `createRoot()` on the container; without this
      // the previous root (and its Redux store, sagas and OpenSeadragon
      // viewers) would outlive the component, and rebooting into the same div
      // would stack a second root on top of it.
      instance?.unmount();
      instance = null;
    };
    // manifestUrls is intentionally tracked via manifestUrlsKey: Mirador only
    // needs to reboot when the actual set of manifests changes, not on every
    // render that happens to pass a new array with the same contents.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [containerId, language, manifestUrlsKey]);

  return (
    <div
      id={containerId}
      className={cn('overflow-hidden', className)}
      style={{ contain: 'layout' }}
    />
  );
}
