'use client';

import * as React from 'react';

import { isDbId } from '@/lib/annotation-popup-utils';
import { hasPopupAnnotationChanges } from '@/lib/manuscript-viewer-popup-utils';
import { isEditableTarget, useHotkeys, type HotkeyDefinition } from '@/hooks/use-hotkeys';
import type { Annotation, ViewerApi } from '@/components/manuscript/manuscript-annotorious';
import type { AnnotationCreationKind, PopupRecord } from '@/types/annotation-viewer';

const LEGACY_SHORTCUT_PAN_STEP = 60;

// Ctrl+S must still not open the browser's own dialog.
const ignore = (event: KeyboardEvent) => event.preventDefault();
const SAVING_HOTKEYS: HotkeyDefinition[] = [
  { key: 's', metaKey: true, allowInEditable: true, handler: ignore },
  { key: 's', ctrlKey: true, allowInEditable: true, handler: ignore },
];

interface UseViewerShortcutsArgs {
  viewerApiRef: React.RefObject<ViewerApi | null>;
  activePopupRecord: PopupRecord | null;
  openPopups: PopupRecord[];
  annotationFromPopup: (popup: PopupRecord) => Annotation;
  keepPopupValues: (popup: PopupRecord) => void;
  /** Tells the user what the annotation still needs; false when it can be saved. */
  reportMissingDetails: (annotation: Annotation) => boolean;
  getPopupById: (popupId: string) => PopupRecord | null;
  canCreateEditorialAnnotations: boolean;
  canDeleteAnnotations: boolean;
  canPersistAnyAnnotations: boolean;
  isPublicDemoMode: boolean;
  unsavedChanges: number;
  handleConfirmDraftAnnotation: (popupId: string) => Promise<void>;
  /** What the popup's own OK does, when that is allowed. */
  confirmPopup: (popupId: string) => void;
  handleCreateAnnotation: (kind?: AnnotationCreationKind) => void;
  handleDefaultZoom: () => void;
  handleDeleteTool: () => void;
  handleModifyTool: () => void;
  handleMoveTool: () => void;
  handleSave: () => Promise<void>;
  handleToggleFullScreen: () => void;
  handleToggleMoveDrawTool: () => void;
  /** While a save runs, keys do nothing: see `handleSave`. */
  isSaving: boolean;
}

/**
 * Legacy DigiPal toolbar shortcuts, adapted to the current viewer tools, plus
 * the popup save they trigger. Single `useHotkeys` subscription; each entry
 * knows whether it should fire inside text inputs (only Cmd/Ctrl+S — the rest
 * skip when typing).
 */
export function useViewerShortcuts({
  viewerApiRef,
  activePopupRecord,
  openPopups,
  annotationFromPopup,
  keepPopupValues,
  reportMissingDetails,
  getPopupById,
  canCreateEditorialAnnotations,
  canDeleteAnnotations,
  canPersistAnyAnnotations,
  isPublicDemoMode,
  unsavedChanges,
  handleConfirmDraftAnnotation,
  confirmPopup,
  handleCreateAnnotation,
  handleDefaultZoom,
  handleDeleteTool,
  handleModifyTool,
  handleMoveTool,
  handleSave,
  handleToggleFullScreen,
  handleToggleMoveDrawTool,
  isSaving,
}: UseViewerShortcutsArgs) {
  const [isShortcutsOpen, setIsShortcutsOpen] = React.useState(false);
  const canSaveNow = canPersistAnyAnnotations && !isPublicDemoMode && unsavedChanges > 0;
  const [pendingPopupSaveRequest, setPendingPopupSaveRequest] = React.useState(0);
  const handledPendingPopupSaveRef = React.useRef(0);

  const handleSavePopupAnnotation = React.useCallback(
    async (popupId: string) => {
      if (!canPersistAnyAnnotations || isPublicDemoMode) return;
      const popup = getPopupById(popupId);
      if (!popup) return;
      if (isDbId(popup.annotation.id) && !hasPopupAnnotationChanges(popup)) return;

      await handleConfirmDraftAnnotation(popupId);
      setPendingPopupSaveRequest((prev) => prev + 1);
    },
    [canPersistAnyAnnotations, getPopupById, handleConfirmDraftAnnotation, isPublicDemoMode]
  );

  React.useEffect(() => {
    if (pendingPopupSaveRequest === 0) return;
    if (handledPendingPopupSaveRef.current === pendingPopupSaveRequest) return;
    if (!canSaveNow) return;

    handledPendingPopupSaveRef.current = pendingPopupSaveRequest;
    // Deferred save: the popup-save handler bumps a counter, then this waits for
    // canSaveNow (derived from unsavedChanges) to recompute after the confirmed
    // draft commits before firing the async handleSave. Running it in the handler
    // would save before that state propagates.
    void handleSave();
  }, [canSaveNow, handleSave, pendingPopupSaveRequest]);

  const popupsToSave = openPopups.filter(
    (popup) => !isDbId(popup.annotation.id) || hasPopupAnnotationChanges(popup)
  );

  // Every way to save goes through here: saving closes the popups, so what they hold has
  // to be confirmed first.
  const handleSaveWithPopups = () => {
    if (popupsToSave.some((popup) => reportMissingDetails(annotationFromPopup(popup)))) return;

    const active = popupsToSave.find((popup) => popup.id === activePopupRecord?.id);
    for (const popup of popupsToSave) if (popup !== active) keepPopupValues(popup);

    if (active) void handleSavePopupAnnotation(active.id);
    else if (popupsToSave.length > 0) setPendingPopupSaveRequest((prev) => prev + 1);
    else if (canSaveNow) void handleSave();
  };
  const saveRef = React.useRef(handleSaveWithPopups);
  React.useEffect(() => {
    saveRef.current = handleSaveWithPopups;
  });

  // The popup confirms its new box on Enter while it has the focus. Correcting the box with
  // the mouse moves the focus to the image, so Enter has to work from there too.
  const confirmNewBox = (event: KeyboardEvent) => {
    const popup = activePopupRecord;
    if (isSaving || event.key !== 'Enter' || event.repeat || isEditableTarget(event.target)) return;
    if (!popup || isDbId(popup.annotation.id)) return;
    const target = event.target as Element | null;
    if (target?.closest?.('button, a, [role="dialog"], [role="menu"], [role="listbox"]')) return;
    event.preventDefault();
    // Or Annotorious would also select the shape that has the focus.
    event.stopPropagation();
    confirmPopup(popup.id);
  };
  const confirmRef = React.useRef(confirmNewBox);
  React.useEffect(() => {
    confirmRef.current = confirmNewBox;
  });
  // On the way down: Annotorious keeps the Enter pressed on one of its shapes to itself.
  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => confirmRef.current(event);
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, []);

  const zoomIn = React.useCallback(() => viewerApiRef.current?.zoomIn(), [viewerApiRef]);
  const zoomOut = React.useCallback(() => viewerApiRef.current?.zoomOut(), [viewerApiRef]);
  const panBy = React.useCallback(
    (dx: number, dy: number) => {
      viewerApiRef.current?.panByPixels(dx, dy);
    },
    [viewerApiRef]
  );

  const viewerHotkeys = React.useMemo<HotkeyDefinition[]>(() => {
    const accept = (handler: () => void) => (event: KeyboardEvent) => {
      event.preventDefault();
      handler();
    };
    const save = (event: KeyboardEvent) => {
      if (!canPersistAnyAnnotations || isPublicDemoMode) return;
      event.preventDefault();
      saveRef.current();
    };
    const defs: HotkeyDefinition[] = [
      // Cmd/Ctrl+S — only shortcut that's allowed inside text inputs.
      { key: 's', metaKey: true, allowInEditable: true, handler: save },
      { key: 's', ctrlKey: true, allowInEditable: true, handler: save },
      { key: 's', handler: save },

      { key: 'Home', handler: accept(handleDefaultZoom) },
      { key: 'f', handler: accept(handleToggleFullScreen) },
      { key: 'g', handler: accept(handleMoveTool) },
      { key: 'm', handler: accept(handleModifyTool) },
      { key: 'd', handler: accept(() => handleCreateAnnotation()) },
      { key: 'r', handler: accept(() => handleCreateAnnotation()) },
      { key: ' ', handler: accept(handleToggleMoveDrawTool) },
      { key: '?', shiftKey: true, handler: accept(() => setIsShortcutsOpen(true)) },

      // Zoom in: Z, +, =
      { key: 'z', handler: accept(zoomIn) },
      { key: '+', handler: accept(zoomIn) },
      { key: '=', handler: accept(zoomIn) },
      // Zoom out: -, _
      { key: '-', handler: accept(zoomOut) },
      { key: '_', handler: accept(zoomOut) },

      // Shift-Arrow pan (Shift required so plain arrow keys still belong to OSD)
      {
        key: 'ArrowUp',
        shiftKey: true,
        handler: accept(() => panBy(0, -LEGACY_SHORTCUT_PAN_STEP)),
      },
      {
        key: 'ArrowDown',
        shiftKey: true,
        handler: accept(() => panBy(0, LEGACY_SHORTCUT_PAN_STEP)),
      },
      {
        key: 'ArrowLeft',
        shiftKey: true,
        handler: accept(() => panBy(-LEGACY_SHORTCUT_PAN_STEP, 0)),
      },
      {
        key: 'ArrowRight',
        shiftKey: true,
        handler: accept(() => panBy(LEGACY_SHORTCUT_PAN_STEP, 0)),
      },
    ];

    if (canCreateEditorialAnnotations) {
      defs.push({ key: 'e', handler: accept(() => handleCreateAnnotation('editorial')) });
    }

    if (canDeleteAnnotations) {
      const del = accept(handleDeleteTool);
      defs.push({ key: 'x', handler: del });
      defs.push({ key: 'Delete', handler: del });
      defs.push({ key: 'Backspace', shiftKey: true, handler: del });
    }

    return defs;
  }, [
    canCreateEditorialAnnotations,
    canDeleteAnnotations,
    canPersistAnyAnnotations,
    handleCreateAnnotation,
    handleDefaultZoom,
    handleDeleteTool,
    handleModifyTool,
    handleMoveTool,
    handleToggleFullScreen,
    handleToggleMoveDrawTool,
    isPublicDemoMode,
    panBy,
    zoomIn,
    zoomOut,
  ]);
  useHotkeys(isSaving ? SAVING_HOTKEYS : viewerHotkeys);

  return {
    isShortcutsOpen,
    setIsShortcutsOpen,
    handleSavePopupAnnotation,
    handleSaveWithPopups,
    canSave: canSaveNow || popupsToSave.length > 0,
  };
}
