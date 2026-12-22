import type { Annotation as A9sAnnotation } from '@/components/manuscript/manuscript-annotorious';
import type { ShapeSuggestion } from '@/types/glyph-assist';

export type AnnotationPopupEditorMode =
  | 'public_demo_draft'
  | 'public_existing'
  | 'standard_draft'
  | 'standard_existing'
  | 'editorial_draft'
  | 'editorial_existing'
  | 'editorial_read_only';

export type A9sFeatureDetail = {
  id: number;
  name: string;
};

export type A9sGraphComponent = {
  component: number;
  componentName?: string;
  features: number[];
  featureDetails?: A9sFeatureDetail[];
};

export type A9sPositionDetail = {
  id: number;
  name: string;
};

export type A9sWithMeta = A9sAnnotation & {
  body?: Array<{ value?: string; type?: string; purpose?: string }>;
  _meta?: {
    allographId?: number;
    handId?: number;
    numFeatures?: number;
    isDescribed?: boolean;
    annotationType?: string;
    note?: string;
    internalNote?: string;
    graphcomponentSet?: A9sGraphComponent[];
    positions?: number[];
    positionDetails?: A9sPositionDetail[];
    /** The model's suggestion this draft came from, which its save closes as accepted. */
    suggestionId?: number;
  };
};

export type DraftSharePayload = {
  id: string;
  target: A9sAnnotation['target'];
  body?: A9sAnnotation['body'];
  _meta?: A9sWithMeta['_meta'];
};

export type AnnotationVisibilityFilters = {
  allographIds: number[];
  handIds: number[];
  showEditorial: boolean;
  showPublicAnnotations: boolean;
};

export type ToolbarPosition = 'vertical' | 'horizontal';

/** Which annotation layer(s) the viewer surfaces. */
export type ViewerAnnotationMode = 'allograph' | 'text' | 'both';
/** Where the transcription/translation panel sits relative to the image. */
export type TextPanelPosition = 'right' | 'left' | 'bottom';
/** Which text(s) the panel shows. */
export type TextDisplayMode = 'transcription' | 'translation' | 'both';

export type AnnotationViewerSettings = {
  allowMultipleBoxes: boolean;
  selectMultipleAnnotations: boolean;
  toolbarPosition: ToolbarPosition;
  /** Allograph (glyph) layer, text-region layer, or both at once. */
  viewMode: ViewerAnnotationMode;
  textPanelPosition: TextPanelPosition;
  textDisplayMode: TextDisplayMode;
};

export type PopupRecord = {
  id: string;
  annotation: A9sWithMeta;
  popupTab: 'details' | 'components' | 'positions' | 'notes' | 'explain';
  shareUrl: string;
  isShareUrlVisible: boolean;
  draftAllographText: string;
  draftNoteText: string;
  draftAllographId: number | null;
  draftHandId: number | null;
  draftInternalNoteText: string;
  draftGraphcomponentSet: A9sGraphComponent[];
  draftPositionIds: number[];
  // True when this draft's allograph was pre-chosen from the header dropdown
  // (the "allograph" field above the image editor). In that case the popup
  // shows the allograph read-only instead of an editable searchable select.
  allographLocked: boolean;
  /** What a model said about this draft's shape, when asked. */
  suggestion?: ShapeSuggestion | null;
};

export type ViewerMode = 'public' | 'editor';
export type AnnotationCreationKind = 'public' | 'editorial';

export interface ViewerCapabilities {
  /**
   * Public annotation creation:
   * - public user: yes, but draft/demo only
   * - logged-in editor/admin: yes, and can persist
   */
  canCreatePublicAnnotations: boolean;
  canPersistPublicAnnotations: boolean;

  /**
   * Editorial annotation creation:
   * - public user: no
   * - logged-in editor/admin: yes, and can persist
   */
  canCreateEditorialAnnotations: boolean;
  canPersistEditorialAnnotations: boolean;

  /**
   * Existing persisted annotation operations.
   */
  canDeleteAnnotations: boolean;
  canModifyAnnotations: boolean;

  /**
   * Show editorial-only controls in shared UI.
   */
  canViewEditorialControls: boolean;

  /**
   * Settings button is available in both public and logged-in layers.
   */
  canUseSettings: boolean;

  /**
   * Logged-in/editor-only settings options.
   * The settings panel remains shared; its contents differ by capability.
   */
  canUseEditorSettings: boolean;

  canEditTexts: boolean;
}

export type AnnotationEditorSource = 'persisted' | 'draft';
export type AnnotationEditorDirtyState = 'clean' | 'created' | 'updated' | 'deleted';

export interface AnnotationEditorRecord {
  id: string;
  annotation: A9sWithMeta;
  source: AnnotationEditorSource;
  dirtyState: AnnotationEditorDirtyState;
  isDeleted: boolean;
  lastTouchedAt: number;
}

export type AnnotationEditorRecordMap = Record<string, AnnotationEditorRecord>;

export interface AnnotationPopupCapabilities {
  canShare: boolean;
  canUseCollection: boolean;
  canEditDraft: boolean;
  canPersistDraft: boolean;
  canViewEditorMeta: boolean;
  canEditEditorial: boolean;
}

export interface AnnotationPopupMetaSummary {
  kindLabel: string;
  allographLabel?: string | null;
  handLabel?: string | null;
}
