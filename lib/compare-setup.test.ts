import { describe, expect, it } from 'vitest';

import { encodeBase64Url } from './base64url';
import {
  canvasIdForManifest,
  canvasImageIdFromCanvasId,
  compareSetupToSearchParams,
  createCompareShareUrl,
  parseCompareSearchParams,
  sanitizeCompareViews,
  type CompareSetupState,
} from './compare-setup';

const MAX = 4;

describe('canvas id helpers', () => {
  it('reads the item-image id out of one of our canvas ids', () => {
    expect(canvasImageIdFromCanvasId('https://api.example/api/v1/iiif/canvas/42')).toBe(42);
    expect(canvasImageIdFromCanvasId('https://elsewhere/canvas/p1')).toBeUndefined();
    expect(canvasImageIdFromCanvasId(undefined)).toBeUndefined();
  });

  it('builds the canvas id on the manifest URL base', () => {
    expect(canvasIdForManifest('https://api.example/api/v1/iiif/item-parts/7/manifest', 42)).toBe(
      'https://api.example/api/v1/iiif/canvas/42'
    );
    expect(canvasIdForManifest('https://other/manifest.json', 42)).toBeUndefined();
  });
});

describe('compare links', () => {
  const state: CompareSetupState = {
    itemPartIds: [12, 34, 56],
    views: {
      12: { canvasImageId: 901, viewport: { x: 1203.4, y: 880.6, zoom: 0.0012345678 } },
      56: { canvasImageId: 77 },
    },
  };

  it('round-trips manuscripts, folios and viewports (rounded)', () => {
    const parsed = parseCompareSearchParams(compareSetupToSearchParams(state), MAX);
    expect(parsed).toEqual({
      itemPartIds: [12, 34, 56],
      views: {
        12: { canvasImageId: 901, viewport: { x: 1203, y: 881, zoom: 0.001235 } },
        56: { canvasImageId: 77 },
      },
      hadInvalidParts: false,
    });
  });

  it('omits the view payload when no window has moved', () => {
    expect(compareSetupToSearchParams({ itemPartIds: [1, 2], views: {} })).toBe('m=1,2');
  });

  it('builds an absolute /compare URL', () => {
    expect(createCompareShareUrl({ itemPartIds: [1], views: {} }, 'https://site.example/')).toBe(
      'https://site.example/compare?m=1'
    );
  });

  it('keeps links short enough to paste', () => {
    const full: CompareSetupState = {
      itemPartIds: [1001, 1002, 1003, 1004],
      views: Object.fromEntries(
        [1001, 1002, 1003, 1004].map((id) => [
          id,
          { canvasImageId: 123456, viewport: { x: 12345.67, y: 23456.78, zoom: 0.000123456 } },
        ])
      ),
    };
    expect(createCompareShareUrl(full, 'https://beta.archetype-pal.ink').length).toBeLessThan(300);
  });

  it('returns null when the query names no manuscripts', () => {
    expect(parseCompareSearchParams('', MAX)).toBeNull();
    expect(parseCompareSearchParams('foo=bar', MAX)).toBeNull();
  });

  it('drops malformed and duplicate ids but keeps the rest', () => {
    expect(parseCompareSearchParams('m=3,abc,3,-1,0,1.5,9', MAX)).toEqual({
      itemPartIds: [3, 9],
      views: {},
      hadInvalidParts: true,
    });
  });

  it('flags a link whose ids are all unusable', () => {
    expect(parseCompareSearchParams('m=abc', MAX)).toEqual({
      itemPartIds: [],
      views: {},
      hadInvalidParts: true,
    });
  });

  it(`caps the list at ${MAX} manuscripts`, () => {
    const parsed = parseCompareSearchParams('m=1,2,3,4,5,6', MAX);
    expect(parsed?.itemPartIds).toEqual([1, 2, 3, 4]);
    expect(parsed?.hadInvalidParts).toBe(true);
  });

  it('opens the manuscripts without views when the view payload is unreadable', () => {
    for (const v of ['%%%', encodeBase64Url('not json'), encodeBase64Url('{"v":99,"w":[]}')]) {
      expect(parseCompareSearchParams(`m=1,2&v=${v}`, MAX)).toEqual({
        itemPartIds: [1, 2],
        views: {},
        hadInvalidParts: true,
      });
    }
  });

  it('ignores malformed window entries inside a valid payload', () => {
    const v = encodeBase64Url(JSON.stringify({ v: 1, w: [[5, 1, 2, -1], 'x', [0, 1, 2, 3]] }));
    expect(parseCompareSearchParams(`m=1,2,3&v=${v}`, MAX)).toEqual({
      itemPartIds: [1, 2, 3],
      // [1]: zoom must be positive, so only the canvas survives; [2]: not an array;
      // [3]: no canvas but a valid viewport.
      views: { 1: { canvasImageId: 5 }, 3: { viewport: { x: 1, y: 2, zoom: 3 } } },
      hadInvalidParts: false,
    });
  });

  it('gives each manuscript its own view when an id in the link is dropped', () => {
    const v = encodeBase64Url(JSON.stringify({ v: 1, w: [[5], [6], [7]] }));

    expect(parseCompareSearchParams(`m=2,abc,23&v=${v}`, MAX)).toEqual({
      itemPartIds: [2, 23],
      views: { 2: { canvasImageId: 5 }, 23: { canvasImageId: 7 } },
      hadInvalidParts: true,
    });
    // An id taken out by hand: which views are left cannot be told.
    expect(parseCompareSearchParams(`m=2,23&v=${v}`, MAX)).toEqual({
      itemPartIds: [2, 23],
      views: {},
      hadInvalidParts: true,
    });
  });
});

describe('sanitizeCompareViews', () => {
  it('keeps valid views and drops the rest', () => {
    expect(
      sanitizeCompareViews({
        1: { canvasImageId: 4, viewport: { x: 1, y: 2, zoom: 0.5 } },
        2: { canvasImageId: 'nope' },
        abc: { canvasImageId: 4 },
        3: null,
      })
    ).toEqual({ 1: { canvasImageId: 4, viewport: { x: 1, y: 2, zoom: 0.5 } } });
    expect(sanitizeCompareViews('garbage')).toEqual({});
  });
});
