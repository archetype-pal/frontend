import Dexie, { type Table, type Transaction } from 'dexie';

export interface LightboxImage {
  id: string; // Unique ID for lightbox (not the original image ID)
  originalId: number; // Original image/graph ID from system
  type: 'image' | 'graph';
  imageUrl: string; // IIIF URL or direct image URL
  thumbnailUrl?: string;
  metadata: {
    item_type_label?: string;
    manuscript_label?: string;
    annotation_type?: string | null;
    shelfmark?: string;
    locus?: string;
    allograph?: string;
    hand_name?: string;
    repository_name?: string;
    repository_city?: string;
    date?: string;
    [key: string]: unknown;
  };
  workspaceId: string;
  position: {
    x: number;
    y: number;
    zIndex: number;
  };
  size: {
    width: number;
    height: number;
  };
  transform: {
    opacity: number;
    brightness: number;
    contrast: number;
    rotation: number;
    flipX: boolean;
    flipY: boolean;
    grayscale: boolean;
    // Advanced filters — optional so existing records (and the create path)
    // need no migration; readers default them (invert off, saturate 100%).
    invert?: boolean;
    saturate?: number;
    sepia?: number;
  };
  createdAt: number;
  updatedAt: number;
}

export interface LightboxWorkspace {
  id: string;
  name: string;
  images: string[]; // Array of image IDs
  createdAt: number;
  updatedAt: number;
}

/**
 * A named, browser-local (IndexedDB) snapshot of the lightbox.
 *
 * Do NOT remove this as a "duplicate" of server worksets: worksets are
 * token-gated ("only for signed-in users") and there is no public sign-up, so
 * worksets are unreachable for the lightbox's primary audience — anonymous
 * public researchers. Sessions are their only save mechanism. The two tiers are
 * intentional (local-anonymous vs authenticated-server-shareable); the payload
 * shape overlaps but the capability/audience does not.
 */
export interface LightboxSession {
  id: string;
  name: string;
  workspaces: LightboxWorkspace[];
  images: LightboxImage[];
  createdAt: number;
  updatedAt: number;
}

export type AnnotationShape =
  | { type: 'rect'; x: number; y: number; width: number; height: number }
  | { type: 'freehand'; points: { x: number; y: number }[] };

export interface LightboxAnnotation {
  id: string;
  imageId: string;
  shape: AnnotationShape;
  label: string;
  color: string;
  /** @deprecated Use `shape` instead. Kept for compatibility with older records. */
  annotation?: unknown;
  createdAt: number;
  updatedAt: number;
}

export interface LightboxRegion {
  id: string;
  imageId: string;
  workspaceId: string;
  title: string;
  coordinates: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  imageData: string; // Base64 or blob URL
  metadata: {
    manuscript?: string;
    [key: string]: unknown;
  };
  createdAt: number;
}

export interface LightboxStickyNote {
  id: string;
  workspaceId: string;
  text: string;
  color: string;
  position: { x: number; y: number };
  size: { width: number; height: number };
  createdAt: number;
  updatedAt: number;
}

class LightboxDatabase extends Dexie {
  images!: Table<LightboxImage>;
  workspaces!: Table<LightboxWorkspace>;
  sessions!: Table<LightboxSession>;
  annotations!: Table<LightboxAnnotation>;
  regions!: Table<LightboxRegion>;
  stickyNotes!: Table<LightboxStickyNote>;

  constructor() {
    super('LightboxDatabase');
    this.version(1).stores({
      images: 'id, originalId, type, workspaceId, createdAt',
      workspaces: 'id, createdAt',
      sessions: 'id, name, createdAt',
      annotations: 'id, imageId, createdAt',
      regions: 'id, imageId, workspaceId, createdAt',
    });
    this.version(2).stores({
      images: 'id, originalId, type, workspaceId, createdAt',
      workspaces: 'id, createdAt',
      sessions: 'id, name, createdAt',
      annotations: 'id, imageId, createdAt',
      regions: 'id, imageId, workspaceId, createdAt',
      stickyNotes: 'id, workspaceId, createdAt',
    });
    this.version(3).upgrade(fixEarlyImages);
  }
}

/**
 * Images stored by the first lightbox had oversized boxes, full-size URLs and positions off
 * the screen. A new database never comes here, so what a visitor or a workset laid out stays.
 */
async function fixEarlyImages(tx: Transaction): Promise<void> {
  // Until this version the same fix ran on page load, and left this mark.
  if (Number(localStorage.getItem('lightbox-migration-version')) >= 2) return;
  const MAX_DIM = 400;
  const GAP = 20;
  const COLS = 2;
  const placed = new Map<string, number>();
  await tx
    .table<LightboxImage>('images')
    .toCollection()
    .modify((img) => {
      const idx = placed.get(img.workspaceId) ?? 0;
      placed.set(img.workspaceId, idx + 1);
      img.imageUrl = img.imageUrl?.replace('/full/max/', '/full/!1200,1200/');
      if (img.size.width > MAX_DIM * 1.5 || img.size.height > MAX_DIM * 1.5) {
        img.size = { width: MAX_DIM, height: MAX_DIM };
      }
      img.position = {
        ...img.position,
        x: GAP + (idx % COLS) * (MAX_DIM + GAP),
        y: GAP + Math.floor(idx / COLS) * (MAX_DIM + GAP),
      };
    });
}

// Lazy-initialized DB: only created in the browser to avoid SSR/Node errors
let dbInstance: LightboxDatabase | null = null;

function getDb(): LightboxDatabase {
  if (typeof window === 'undefined') {
    throw new Error('Lightbox DB is only available in the browser');
  }
  if (!dbInstance) {
    dbInstance = new LightboxDatabase();
  }
  return dbInstance;
}

// Helper functions (use getDb() so they only run in browser)
export async function saveImage(image: LightboxImage): Promise<string> {
  return await getDb().images.put(image);
}

export async function saveRegion(region: LightboxRegion): Promise<string> {
  return await getDb().regions.put(region);
}

export async function getWorkspaceRegions(workspaceId: string): Promise<LightboxRegion[]> {
  return await getDb().regions.where('workspaceId').equals(workspaceId).toArray();
}

export async function getWorkspaceImages(workspaceId: string): Promise<LightboxImage[]> {
  return await getDb().images.where('workspaceId').equals(workspaceId).toArray();
}

/** What was drawn on or cropped from an image. */
export interface LightboxImageWork {
  annotations: LightboxAnnotation[];
  regions: LightboxRegion[];
}

/** Deletes an image with its drawings and crops, and returns those so they can be put back. */
export async function deleteImage(id: string): Promise<LightboxImageWork> {
  const database = getDb();
  const annotations = await database.annotations.where('imageId').equals(id).toArray();
  const regions = await database.regions.where('imageId').equals(id).toArray();
  await database.images.delete(id);
  await database.annotations.bulkDelete(annotations.map((annotation) => annotation.id));
  await database.regions.bulkDelete(regions.map((region) => region.id));
  return { annotations, regions };
}

export async function saveImageWork({ annotations, regions }: LightboxImageWork): Promise<void> {
  await getDb().annotations.bulkPut(annotations);
  await getDb().regions.bulkPut(regions);
}

export async function saveWorkspace(workspace: LightboxWorkspace): Promise<string> {
  return await getDb().workspaces.put(workspace);
}

export async function getAllWorkspaces(): Promise<LightboxWorkspace[]> {
  return await getDb().workspaces.toArray();
}

export async function deleteWorkspace(id: string): Promise<void> {
  const images = await getWorkspaceImages(id);
  await Promise.all(images.map((img) => deleteImage(img.id)));
  await getDb().workspaces.delete(id);
  // Sticky notes and regions are keyed by workspaceId, not image id, so the
  // deleteImage cascade above misses them. Clear them explicitly to avoid
  // orphaned workspace-scoped rows accumulating in IndexedDB.
  await getDb().stickyNotes.where('workspaceId').equals(id).delete();
  await getDb().regions.where('workspaceId').equals(id).delete();
}

/**
 * Store the workspaces of a saved session or workset beside the reader's others. A workspace
 * that is already there is replaced, its images included. One transaction, so initialize()
 * never sees half of it.
 */
export async function putWorkspaces(
  workspaces: LightboxWorkspace[],
  images: LightboxImage[]
): Promise<void> {
  const database = getDb();
  await database.transaction('rw', database.workspaces, database.images, async () => {
    await database.images
      .where('workspaceId')
      .anyOf(workspaces.map((workspace) => workspace.id))
      .delete();
    await database.workspaces.bulkPut(workspaces);
    await database.images.bulkPut(images);
  });
}

/** Whether `putWorkspaces` would overwrite or drop an image as it is stored now. */
export async function wouldReplaceWork(
  workspaces: LightboxWorkspace[],
  images: LightboxImage[]
): Promise<boolean> {
  const loaded = new Map(images.map((image) => [image.id, image.updatedAt]));
  const stored = await Promise.all(workspaces.map(({ id }) => getWorkspaceImages(id)));
  return stored.flat().some((image) => loaded.get(image.id) !== image.updatedAt);
}

export async function saveSession(session: LightboxSession): Promise<string> {
  return await getDb().sessions.put(session);
}

export async function getSession(id: string): Promise<LightboxSession | undefined> {
  return await getDb().sessions.get(id);
}

export async function getAllSessions(): Promise<LightboxSession[]> {
  // Order by an indexed key — the `sessions` store indexes `createdAt`, not
  // `updatedAt`, and Dexie's orderBy throws SchemaError on a non-indexed key.
  return await getDb().sessions.orderBy('createdAt').reverse().toArray();
}

export async function deleteSession(id: string): Promise<void> {
  await getDb().sessions.delete(id);
}

export async function saveAnnotation(annotation: LightboxAnnotation): Promise<string> {
  return await getDb().annotations.put(annotation);
}

export async function getImageAnnotations(imageId: string): Promise<LightboxAnnotation[]> {
  return await getDb().annotations.where('imageId').equals(imageId).toArray();
}

export async function deleteAnnotation(id: string): Promise<void> {
  await getDb().annotations.delete(id);
}

export async function saveStickyNote(note: LightboxStickyNote): Promise<string> {
  return await getDb().stickyNotes.put(note);
}

export async function getWorkspaceStickyNotes(workspaceId: string): Promise<LightboxStickyNote[]> {
  return await getDb().stickyNotes.where('workspaceId').equals(workspaceId).toArray();
}

export async function deleteStickyNote(id: string): Promise<void> {
  await getDb().stickyNotes.delete(id);
}
