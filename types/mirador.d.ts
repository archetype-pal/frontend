declare module 'mirador' {
  export interface MiradorWindowConfig {
    manifestId: string;
    /** The canvas to open on, instead of the manifest's first. */
    canvasId?: string;
    /** The OpenSeadragon viewport to open with (centre in image pixels + OSD zoom). */
    initialViewerConfig?: { x: number; y: number; zoom: number };
  }

  /** The slice of Mirador's Redux state the Compare page reads back. */
  export interface MiradorState {
    windows?: Record<string, { manifestId?: string; canvasId?: string }>;
    viewers?: Record<string, { x?: number; y?: number; zoom?: number } | null>;
    manifests?: Record<string, { json?: { items?: { id: string }[] } }>;
  }

  export interface MiradorStore {
    getState(): MiradorState;
    subscribe(listener: () => void): () => void;
    dispatch(action: { type: string; [key: string]: unknown }): unknown;
  }

  export interface MiradorConfig {
    id: string;
    /** UI language (a key of Mirador's bundled locales, e.g. 'en' | 'fr' | 'de'). */
    language?: string;
    windows: MiradorWindowConfig[];
    workspace?: { type?: string; showZoomControls?: boolean };
    window?: {
      allowClose?: boolean;
      allowMaximize?: boolean;
      sideBarOpenByDefault?: boolean;
      defaultSideBarPanel?: string;
    };
  }

  export interface MiradorInstance {
    store: MiradorStore;
    /** Unmounts Mirador's React root from the container (see src/lib/MiradorViewer.jsx). */
    unmount(): void;
  }

  const Mirador: {
    viewer(config: MiradorConfig, plugins?: unknown[]): MiradorInstance;
  };

  export default Mirador;
}
