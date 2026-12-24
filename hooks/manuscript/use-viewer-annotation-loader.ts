'use client';

import * as React from 'react';

import { buildInitialViewerAnnotations } from '@/lib/manuscript-viewer-annotations';
import type {
  Annotation as A9sAnnotation,
  ViewerApi,
} from '@/components/manuscript/manuscript-annotorious';

interface UseViewerAnnotationLoaderArgs {
  imageId: string;
  manuscriptImage: { id: number | string; iiif_image: string } | null | undefined;
  imageHeight: number | null | undefined;
  allographNameById: Map<number, string>;
  isPublicDemoMode: boolean;
  canViewEditorialControls: boolean;
  isAuthenticated: boolean;
  resetEditorFrom: (annotations: A9sAnnotation[]) => void;
  viewerApiRef: React.RefObject<ViewerApi | null>;
}

/**
 * Owns the image's saved annotations: the initial load, and the reload behind
 * "reset view". Both go through one `buildInitialViewerAnnotations` call so the
 * parameter set cannot drift between them — they differ only in `currentUrl`,
 * deliberately: the initial load honours a deep link, a reset must not re-apply
 * one.
 */
export function useViewerAnnotationLoader({
  imageId,
  manuscriptImage,
  imageHeight,
  allographNameById,
  isPublicDemoMode,
  canViewEditorialControls,
  isAuthenticated,
  resetEditorFrom,
  viewerApiRef,
}: UseViewerAnnotationLoaderArgs) {
  const [initialA9sAnnots, setInitialA9sAnnots] = React.useState<A9sAnnotation[]>([]);
  // The image whose annotations are loaded, else null. initialA9sAnnots can't say
  // this: it is `[]` both before the first load and for a genuinely empty image.
  const [annotationsLoadedFor, setAnnotationsLoadedFor] = React.useState<string | null>(null);

  // Read through a ref: refreshed allographs must not re-run the load below,
  // which would discard unsaved edits.
  const allographNameByIdRef = React.useRef(allographNameById);
  React.useEffect(() => {
    allographNameByIdRef.current = allographNameById;
  }, [allographNameById]);

  const build = React.useCallback(
    (extra: { currentViewerAnnotations: A9sAnnotation[]; currentUrl?: string }) => {
      if (!manuscriptImage || !imageHeight) return null;
      return buildInitialViewerAnnotations({
        itemImageId: String(manuscriptImage.id),
        iiifImage: manuscriptImage.iiif_image,
        imageHeight,
        allographNameById: allographNameByIdRef.current,
        isPublicDemoMode,
        includeEditorial: canViewEditorialControls,
        includeText: true,
        authenticated: isAuthenticated,
        ...extra,
      });
    },
    [canViewEditorialControls, imageHeight, isPublicDemoMode, manuscriptImage, isAuthenticated]
  );

  React.useEffect(() => {
    let isMounted = true;

    const load = async () => {
      try {
        const merged = await build({
          currentViewerAnnotations: viewerApiRef.current?.getAnnotations?.() ?? [],
        });
        if (merged === null || !isMounted) return;

        setInitialA9sAnnots(merged);
        resetEditorFrom(merged);
        setAnnotationsLoadedFor(imageId);
      } catch {
        if (isMounted) {
          setInitialA9sAnnots([]);
          resetEditorFrom([]);
          setAnnotationsLoadedFor(null); // don't-know, not nothing-is-live
        }
      }
    };

    void load();

    return () => {
      isMounted = false;
    };
  }, [
    build,
    imageId, // stamped into annotationsLoadedFor; a stale id would gate the wrong image
    resetEditorFrom,
    viewerApiRef,
  ]);

  /** Reload from the server, discarding local state. Throws if the fetch fails. */
  return { initialA9sAnnots, setInitialA9sAnnots, annotationsLoadedFor };
}
