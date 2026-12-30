'use client';

import * as React from 'react';

import { useMediaQuery } from '@/hooks/use-media-query';
import { useResizableTextPanel } from '@/hooks/use-resizable-text-panel';
import type { AnnotationViewerSettings, TextDisplayMode } from '@/types/annotation-viewer';

interface UseViewerTextModeArgs {
  imageId: string;
  imageTexts: Array<{ type: string }>;
  viewerSettings: AnnotationViewerSettings;
}

/**
 * A text view the URL asks for, for this visit only: a text search hit
 * (`?q=william`) shows both texts, a clause hit or a backoffice "open in viewer"
 * link (`#mode=text&panel=translation`) shows what it names. `display: null`
 * keeps the saved text display.
 */
interface UrlTextView {
  display: TextDisplayMode | null;
}

function textViewFromUrl(): UrlTextView | null {
  if (new URLSearchParams(window.location.search).get('q')) return { display: 'both' };
  const hash = new URLSearchParams(window.location.hash.slice(1));
  if (hash.get('mode') !== 'text') return null;
  const panel = hash.get('panel');
  const named = panel === 'transcription' || panel === 'translation' || panel === 'both';
  return { display: named ? panel : null };
}

/**
 * View mode (Allograph / Text / Both) and the text panel derived from it.
 *
 * `viewMode` is the single source of truth; the text panel and the text-region
 * annotation layer are both derived from it. An image with no texts can never
 * enter a text view, so we clamp to 'allograph' to avoid a blank canvas.
 */
export function useViewerTextMode({ imageId, imageTexts, viewerSettings }: UseViewerTextModeArgs) {
  const hasTexts = imageTexts.length > 0;
  // The Transcription/Translation/Both chooser lives in the Settings panel; it is
  // only offered when both kinds exist (otherwise there is nothing to choose).
  const hasTranscription = React.useMemo(
    () => imageTexts.some((t) => t.type.toLowerCase() === 'transcription'),
    [imageTexts]
  );
  const hasTranslation = React.useMemo(
    () => imageTexts.some((t) => t.type.toLowerCase() === 'translation'),
    [imageTexts]
  );
  const showTextDisplay = hasTranscription && hasTranslation;

  // A URL's text view (see `UrlTextView`) is transient: it never persists a
  // view-mode preference (that lives in localStorage). Re-derived per image
  // with the React "store info from previous renders" pattern instead of an
  // effect. The window guard keeps the first (SSR/hydration) render at `null`,
  // so there is no hydration mismatch. A deliberate mode toggle clears it
  // (`clearUrlTextView`), and picking a text display in Settings drops its
  // display, both until the next image.
  const [urlTextView, setUrlTextView] = React.useState<UrlTextView | null>(null);
  const prevUrlKeyRef = React.useRef<string | null>(null);
  const urlKey = `${imageId}|${hasTexts}`;
  if (prevUrlKeyRef.current !== urlKey) {
    prevUrlKeyRef.current = urlKey;
    if (typeof window !== 'undefined') setUrlTextView(hasTexts ? textViewFromUrl() : null);
  }
  const prevTextDisplayRef = React.useRef(viewerSettings.textDisplayMode);
  if (prevTextDisplayRef.current !== viewerSettings.textDisplayMode) {
    prevTextDisplayRef.current = viewerSettings.textDisplayMode;
    if (urlTextView?.display) setUrlTextView({ display: null });
  }
  const clearUrlTextView = React.useCallback(() => setUrlTextView(null), []);

  const effectiveViewMode = !hasTexts
    ? 'allograph'
    : urlTextView && viewerSettings.viewMode === 'allograph'
      ? 'text'
      : viewerSettings.viewMode;
  const effectiveTextDisplayMode =
    urlTextView?.display && showTextDisplay ? urlTextView.display : viewerSettings.textDisplayMode;
  // Pure text view: drawing a region links it to a phrase (no glyph/allograph).
  const textLinkingActive = effectiveViewMode === 'text';
  const showTextPanel = effectiveViewMode !== 'allograph' && hasTexts;
  const textPanelPosition = viewerSettings.textPanelPosition;
  const isBottomDock = textPanelPosition === 'bottom';
  // Splitter sizing only applies on the md+ docked layout; on mobile the panel
  // stacks at a percentage height and the splitter is hidden.
  const isMdUp = useMediaQuery('(min-width: 768px)');
  const textPanelResize = useResizableTextPanel(textPanelPosition, {
    storageKey: 'viewerTextPanelSize',
    defaultWidth: 544, // md:w-[34rem]
    defaultHeight: 320, // ≈ h-[40%]
    minWidth: 320,
    maxWidth: 900,
    minHeight: 160,
    maxHeight: 900,
  });

  return {
    hasTexts,
    hasTranscription,
    hasTranslation,
    showTextDisplay,
    clearUrlTextView,
    effectiveViewMode,
    effectiveTextDisplayMode,
    textLinkingActive,
    showTextPanel,
    textPanelPosition,
    isBottomDock,
    isMdUp,
    textPanelResize,
  };
}
