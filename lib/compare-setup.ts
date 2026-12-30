import { decodeBase64Url, encodeBase64Url } from '@/lib/base64url';
import { isRecord } from '@/lib/is-record';

/**
 * Where one Compare window is: the canvas (folio) it shows, by item-image id,
 * and the OpenSeadragon viewport Mirador keeps for it (`x`/`y` are the centre
 * in image pixels, `zoom` is OSD's viewport zoom).
 */
export interface CompareWindowView {
  canvasImageId?: number;
  viewport?: { x: number; y: number; zoom: number };
}

/** Views keyed by item-part id: each compared manuscript has exactly one window. */
export type CompareViews = Record<number, CompareWindowView>;

/** The manuscripts and views a Compare link or saved setup reproduces. */
export interface CompareSetupState {
  itemPartIds: number[];
  views: CompareViews;
}

export const COMPARE_ITEMS_PARAM = 'm';
export const COMPARE_VIEWS_PARAM = 'v';

/** Bump when the `v` payload changes shape; parsers keep reading older versions. */
const COMPARE_VIEWS_VERSION = 1;

/** `[canvasImageId, x, y, zoom]`; `0` stands for "no canvas"/"no viewport". */
type CompactView = [number, number, number, number] | [number];

const CANVAS_PATH = /\/api\/v1\/iiif\/canvas\/(\d+)$/;
const MANIFEST_PATH = /\/api\/v1\/iiif\/item-parts\/\d+\/manifest$/;

/**
 * The item-image id in one of our IIIF canvas ids
 * (`{base}/api/v1/iiif/canvas/{imageId}`), or undefined for any other id.
 */
export function canvasImageIdFromCanvasId(canvasId: string | undefined): number | undefined {
  const match = canvasId ? CANVAS_PATH.exec(canvasId) : null;
  return match ? Number(match[1]) : undefined;
}

/**
 * The canvas id for `imageId`, on the same base URL as `manifestUrl`. The
 * backend builds both from the request's base URL, so deriving the canvas from
 * the manifest URL Mirador loads keeps them on the same host.
 */
export function canvasIdForManifest(manifestUrl: string, imageId: number): string | undefined {
  if (!MANIFEST_PATH.test(manifestUrl)) return undefined;
  return manifestUrl.replace(MANIFEST_PATH, `/api/v1/iiif/canvas/${imageId}`);
}

function isPositiveInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/** Four significant digits: enough to land on the same detail, short in a URL. */
function roundZoom(zoom: number): number {
  return Number(zoom.toPrecision(4));
}

function compactView(view: CompareWindowView | undefined): CompactView {
  const imageId = view?.canvasImageId ?? 0;
  const viewport = view?.viewport;
  if (!viewport) return [imageId];
  return [imageId, Math.round(viewport.x), Math.round(viewport.y), roundZoom(viewport.zoom)];
}

function viewFromCompact(value: unknown): CompareWindowView | undefined {
  if (!Array.isArray(value)) return undefined;
  const [imageId, x, y, zoom] = value as unknown[];
  const view: CompareWindowView = {};
  if (isPositiveInt(imageId)) view.canvasImageId = imageId;
  if (isFiniteNumber(x) && isFiniteNumber(y) && isFiniteNumber(zoom) && zoom > 0) {
    view.viewport = { x, y, zoom };
  }
  return view.canvasImageId !== undefined || view.viewport ? view : undefined;
}

function hasView(view: CompareWindowView | undefined): boolean {
  return view?.canvasImageId !== undefined || view?.viewport !== undefined;
}

/** The query string (without `?`) that reproduces `state` on /compare. */
export function compareSetupToSearchParams(state: CompareSetupState): string {
  const params = new URLSearchParams();
  params.set(COMPARE_ITEMS_PARAM, state.itemPartIds.join(','));

  if (state.itemPartIds.some((id) => hasView(state.views[id]))) {
    const payload = {
      v: COMPARE_VIEWS_VERSION,
      w: state.itemPartIds.map((id) => compactView(state.views[id])),
    };
    params.set(COMPARE_VIEWS_PARAM, encodeBase64Url(JSON.stringify(payload)));
  }

  // URLSearchParams escapes the comma; the bare form is valid and easier to read.
  return params.toString().replace(/%2C/g, ',');
}

/** The absolute /compare URL that reproduces `state`. */
export function createCompareShareUrl(state: CompareSetupState, siteUrl: string): string {
  return `${siteUrl.replace(/\/$/, '')}/compare?${compareSetupToSearchParams(state)}`;
}

export interface ParsedCompareLink extends CompareSetupState {
  /** True when part of the link was unusable (bad ids, extra ids, bad view payload). */
  hadInvalidParts: boolean;
}

/**
 * `idsInLink` has one entry per id written in the link, null where it was dropped: the views are
 * matched by position, so they only fit the list they were written for.
 */
function parseViews(raw: string, idsInLink: (number | null)[]): CompareViews | null {
  let payload: unknown;
  try {
    payload = JSON.parse(decodeBase64Url(raw));
  } catch {
    return null;
  }
  if (
    !isRecord(payload) ||
    payload.v !== COMPARE_VIEWS_VERSION ||
    !Array.isArray(payload.w) ||
    payload.w.length !== idsInLink.length
  ) {
    return null;
  }

  const views: CompareViews = {};
  payload.w.forEach((entry, index) => {
    const itemPartId = idsInLink[index];
    const view = viewFromCompact(entry);
    if (itemPartId && view) views[itemPartId] = view;
  });
  return views;
}

/**
 * Reads a /compare link's query. Returns null when it names no manuscripts;
 * otherwise keeps every usable part (duplicate or malformed ids are dropped, an
 * unreadable view payload only loses the views) and caps the list at `maxItems`.
 */
export function parseCompareSearchParams(
  search: string | URLSearchParams,
  maxItems: number
): ParsedCompareLink | null {
  const params = typeof search === 'string' ? new URLSearchParams(search) : search;
  const rawItems = params.get(COMPARE_ITEMS_PARAM);
  if (rawItems === null) return null;

  let hadInvalidParts = false;
  const itemPartIds: number[] = [];
  const idsInLink: (number | null)[] = [];
  for (const token of rawItems.split(',')) {
    const trimmed = token.trim();
    if (!trimmed) continue;
    const id = /^\d+$/.test(trimmed) ? Number(trimmed) : NaN;
    if (!isPositiveInt(id) || itemPartIds.includes(id) || itemPartIds.length === maxItems) {
      hadInvalidParts = true;
      idsInLink.push(null);
      continue;
    }
    itemPartIds.push(id);
    idsInLink.push(id);
  }

  if (itemPartIds.length === 0) {
    return { itemPartIds, views: {}, hadInvalidParts: true };
  }

  const rawViews = params.get(COMPARE_VIEWS_PARAM);
  let views: CompareViews = {};
  if (rawViews) {
    const parsed = parseViews(rawViews, idsInLink);
    if (parsed) views = parsed;
    else hadInvalidParts = true;
  }

  return { itemPartIds, views, hadInvalidParts };
}

/** Validates a views map read back from storage, dropping malformed entries. */
export function sanitizeCompareViews(value: unknown): CompareViews {
  if (!isRecord(value)) return {};
  const views: CompareViews = {};
  for (const [key, raw] of Object.entries(value)) {
    const itemPartId = Number(key);
    if (!isPositiveInt(itemPartId) || !isRecord(raw)) continue;
    const viewport = isRecord(raw.viewport) ? raw.viewport : undefined;
    const view = viewFromCompact([
      raw.canvasImageId ?? 0,
      viewport?.x,
      viewport?.y,
      viewport?.zoom,
    ]);
    if (view) views[itemPartId] = view;
  }
  return views;
}
