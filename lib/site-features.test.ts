import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import {
  ALL_FEATURE_KEYS,
  ALL_SECTION_KEYS,
  getDefaultSearchCategory,
  getEnabledSearchCategories,
  getDefaultConfig,
  getDefaultFeatures,
  getDefaultThemeColors,
  hasEnabledSearchCategory,
  isSearchCategoryEnabled,
  mergeFeatureFlags,
  mergeThemeColors,
  normalizeSectionOrder,
  parseSiteFeatures,
  resolveNavOrder,
  type FeatureKey,
  type SectionKey,
} from './site-features';
import { getFacetOrder, SEARCH_RESULT_TYPES } from './search-types';
import { COLUMN_HEADERS_BY_TYPE } from '@/components/search/results-table';

describe('normalizeSectionOrder', () => {
  it.each([undefined, []])('returns the canonical order when input is %s', (input) => {
    expect(normalizeSectionOrder(input)).toEqual(ALL_SECTION_KEYS);
  });

  it('honors a fully-specified custom order verbatim', () => {
    const reversed = [...ALL_SECTION_KEYS].reverse();
    expect(normalizeSectionOrder(reversed)).toEqual(reversed);
  });

  it('appends missing keys (in canonical order) after the user-provided ones', () => {
    const partial: SectionKey[] = ['lightbox', 'collection'];
    const result = normalizeSectionOrder(partial);
    expect(result.slice(0, 2)).toEqual(['lightbox', 'collection']);
    // The remaining keys appear in canonical order
    const remaining = ALL_SECTION_KEYS.filter((k) => !partial.includes(k));
    expect(result.slice(2)).toEqual(remaining);
    expect(result).toHaveLength(ALL_SECTION_KEYS.length);
  });

  it('dedupes repeated keys, keeping the first occurrence', () => {
    const dupes: SectionKey[] = ['lightbox', 'collection', 'lightbox', 'search'];
    const result = normalizeSectionOrder(dupes);
    expect(result.slice(0, 3)).toEqual(['lightbox', 'collection', 'search']);
  });

  it('drops unknown keys that aren’t in ALL_SECTION_KEYS', () => {
    const result = normalizeSectionOrder(['lightbox', 'something-bogus' as SectionKey, 'about']);
    expect(result.slice(0, 2)).toEqual(['lightbox', 'about']);
    expect(result).toHaveLength(ALL_SECTION_KEYS.length);
  });

  it('always returns every canonical key exactly once', () => {
    const messy: SectionKey[] = ['about', 'about', 'bogus' as SectionKey, 'lightbox'];
    const result = normalizeSectionOrder(messy);
    expect(result).toHaveLength(ALL_SECTION_KEYS.length);
    expect(new Set(result)).toEqual(new Set(ALL_SECTION_KEYS));
  });
});

describe('normalizeSectionOrder with menu headings', () => {
  it('keeps heading keys where the admin placed them', () => {
    const result = normalizeSectionOrder(['search', 'heading:help', 'about']);
    expect(result.slice(0, 3)).toEqual(['search', 'heading:help', 'about']);
  });

  it('drops malformed heading keys', () => {
    const result = normalizeSectionOrder(['heading:', 'heading:Bad Slug', 'search']);
    expect(result[0]).toBe('search');
    expect(result).toHaveLength(ALL_SECTION_KEYS.length);
  });
});

describe('resolveNavOrder', () => {
  it('drops headings that no longer exist and appends new ones', () => {
    const result = resolveNavOrder(['heading:gone', 'search', 'heading:help'], ['help', 'events']);
    expect(result).not.toContain('heading:gone');
    expect(result.slice(0, 2)).toEqual(['search', 'heading:help']);
    expect(result.at(-1)).toBe('heading:events');
    expect(result).toHaveLength(ALL_SECTION_KEYS.length + 2);
  });
});

describe('getDefaultConfig', () => {
  it('enables every section by default', () => {
    const cfg = getDefaultConfig();
    for (const key of ALL_SECTION_KEYS) {
      expect(cfg.sections[key]).toBe(true);
    }
  });

  it('uses the canonical section order', () => {
    expect(getDefaultConfig().sectionOrder).toEqual(ALL_SECTION_KEYS);
  });

  it('returns each search category enabled with non-empty defaults', () => {
    const cfg = getDefaultConfig();
    for (const cat of Object.values(cfg.searchCategories)) {
      expect(cat.enabled).toBe(true);
      expect(Array.isArray(cat.visibleColumns)).toBe(true);
      expect(Array.isArray(cat.visibleFacets)).toBe(true);
    }
  });

  it('offers the graphs hand date column and filter but leaves them off', () => {
    const graphs = getDefaultConfig().searchCategories.graphs;

    expect(COLUMN_HEADERS_BY_TYPE.graphs).toContain('Hand Date');
    expect(getFacetOrder('graphs')).toContain('hand_date');
    expect(graphs.visibleColumns).not.toContain('Hand Date');
    expect(graphs.visibleFacets).not.toContain('hand_date');
    expect(getDefaultConfig().searchCategories.manuscripts.visibleFacets).toEqual([
      ...getFacetOrder('manuscripts'),
    ]);
  });

  it('gives each feature flag its own default', () => {
    expect(getDefaultConfig().features).toEqual({
      manuscriptDescriptions: true,
      handScribeDating: false,
    });
  });

  it('enables manuscriptDescriptions — a shipped feature must survive its own flag', () => {
    // The flag is introduced for a feature that is already live, so the default
    // has to reproduce today's behaviour: visible until an admin opts out.
    expect(getDefaultConfig().features.manuscriptDescriptions).toBe(true);
  });

  it('returns fresh feature maps so callers can mutate without affecting defaults', () => {
    const a = getDefaultConfig();
    const b = getDefaultConfig();
    expect(a.features).not.toBe(b.features);
    a.features.manuscriptDescriptions = false;
    expect(b.features.manuscriptDescriptions).toBe(true);
    expect(getDefaultFeatures().manuscriptDescriptions).toBe(true);
  });

  it('returns fresh array instances so callers can mutate without affecting defaults', () => {
    const a = getDefaultConfig();
    const b = getDefaultConfig();
    expect(a.sectionOrder).not.toBe(b.sectionOrder);
    a.sectionOrder.push('lightbox');
    expect(b.sectionOrder).toEqual(ALL_SECTION_KEYS);
    // Same for the per-category arrays
    const firstCat = Object.keys(a.searchCategories)[0]!;
    expect(a.searchCategories[firstCat as keyof typeof a.searchCategories].visibleColumns).not.toBe(
      b.searchCategories[firstCat as keyof typeof b.searchCategories].visibleColumns
    );
  });
});

describe('search category helpers', () => {
  it('returns enabled categories in the canonical search order', () => {
    const cfg = getDefaultConfig();
    cfg.searchCategories.images.enabled = false;
    cfg.searchCategories.graphs.enabled = false;

    expect(getEnabledSearchCategories(cfg)).toEqual(
      SEARCH_RESULT_TYPES.filter((type) => type !== 'images' && type !== 'graphs')
    );
    expect(getDefaultSearchCategory(cfg)).toBe('manuscripts');
    expect(isSearchCategoryEnabled(cfg, 'images')).toBe(false);
    expect(isSearchCategoryEnabled(cfg, 'manuscripts')).toBe(true);
    expect(hasEnabledSearchCategory(cfg)).toBe(true);
  });

  it('detects when every search category is disabled', () => {
    const cfg = getDefaultConfig();
    for (const type of SEARCH_RESULT_TYPES) {
      cfg.searchCategories[type].enabled = false;
    }

    expect(getEnabledSearchCategories(cfg)).toEqual([]);
    expect(getDefaultSearchCategory(cfg)).toBeNull();
    expect(hasEnabledSearchCategory(cfg)).toBe(false);
  });
});

describe('mergeFeatureFlags', () => {
  it('returns the base map when the payload omits `features` entirely', () => {
    // The deploy case: a config file (or an older client's PUT body) written
    // before flags existed. Nothing to merge must mean nothing changes.
    const base = { ...getDefaultFeatures(), manuscriptDescriptions: false };
    expect(mergeFeatureFlags(base, undefined)).toEqual(base);
    expect(mergeFeatureFlags(base, null)).toEqual(base);
  });

  it('applies boolean overrides key by key', () => {
    expect(mergeFeatureFlags(getDefaultFeatures(), { manuscriptDescriptions: false })).toEqual({
      manuscriptDescriptions: false,
      handScribeDating: false,
    });
    expect(
      mergeFeatureFlags(
        { manuscriptDescriptions: false, handScribeDating: true },
        { manuscriptDescriptions: true }
      )
    ).toEqual({ manuscriptDescriptions: true, handScribeDating: true });
  });

  it('ignores non-plain-object payloads instead of spreading them into index keys', () => {
    const base = getDefaultFeatures();
    for (const junk of ['nope', 42, true, ['manuscriptDescriptions']]) {
      expect(mergeFeatureFlags(base, junk)).toEqual(base);
    }
  });

  it('drops unknown keys so garbage never reaches disk', () => {
    const merged = mergeFeatureFlags(getDefaultFeatures(), {
      manuscriptDescriptions: false,
      somethingBogus: true,
    });
    expect(merged).toEqual({ manuscriptDescriptions: false, handScribeDating: false });
    expect(Object.keys(merged)).toEqual([...ALL_FEATURE_KEYS]);
  });

  it('ignores non-boolean values for known keys', () => {
    expect(mergeFeatureFlags(getDefaultFeatures(), { manuscriptDescriptions: 'false' })).toEqual({
      manuscriptDescriptions: true,
      handScribeDating: false,
    });
  });

  it('never mutates the base map', () => {
    const base = getDefaultFeatures();
    mergeFeatureFlags(base, { manuscriptDescriptions: false });
    expect(base.manuscriptDescriptions).toBe(true);
  });
});

describe('getDefaultThemeColors', () => {
  it('reproduces the hardcoded globals.css colours', () => {
    expect(getDefaultThemeColors()).toEqual({
      primaryColor: '#075783',
      primaryForegroundColor: '#faf8f5',
      accentColor: '#f59f0a',
      titleBarBackgroundColor: '#075783',
      titleBarTextColor: '#faf8f5',
      navBarBackgroundColor: '#075783',
      navBarTextColor: '#faf8f5',
    });
  });

  it('returns a fresh object so callers can mutate without affecting defaults', () => {
    const a = getDefaultThemeColors();
    a.primaryColor = '#000000';
    expect(getDefaultThemeColors().primaryColor).toBe('#075783');
  });

  it('included in getDefaultConfig()', () => {
    expect(getDefaultConfig().theme).toEqual(getDefaultThemeColors());
  });
});

describe('mergeThemeColors', () => {
  it('returns the base palette when the payload omits `theme` entirely', () => {
    const base = { ...getDefaultThemeColors(), accentColor: '#123456' };
    expect(mergeThemeColors(base, undefined)).toEqual(base);
    expect(mergeThemeColors(base, null)).toEqual(base);
  });

  it('applies valid hex overrides key by key', () => {
    const base = getDefaultThemeColors();
    expect(mergeThemeColors(base, { accentColor: '#abcdef' })).toEqual({
      ...base,
      accentColor: '#abcdef',
    });
  });

  it('ignores non-plain-object payloads instead of spreading them into index keys', () => {
    const base = getDefaultThemeColors();
    for (const junk of ['nope', 42, true, ['primaryColor']]) {
      expect(mergeThemeColors(base, junk)).toEqual(base);
    }
  });

  it('ignores malformed hex values, keeping the base colour', () => {
    const base = getDefaultThemeColors();
    for (const junk of ['blue', '#fff', '#gggggg', 'rgb(0,0,0)', '']) {
      expect(mergeThemeColors(base, { primaryColor: junk }).primaryColor).toBe(base.primaryColor);
    }
  });

  it('drops unknown keys so garbage never reaches disk', () => {
    const base = getDefaultThemeColors();
    const merged = mergeThemeColors(base, { somethingBogus: '#123456' });
    expect(merged).toEqual(base);
  });

  it('never mutates the base palette', () => {
    const base = getDefaultThemeColors();
    mergeThemeColors(base, { primaryColor: '#123456' });
    expect(base).toEqual(getDefaultThemeColors());
  });
});

describe('feature metadata', () => {
  const messagesDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'messages');
  const catalogue = (locale: 'en' | 'fr') =>
    JSON.parse(readFileSync(join(messagesDir, `${locale}.json`), 'utf8')) as {
      backoffice: {
        siteFeatures: {
          features: Record<string, string>;
          featureDescriptions: Record<string, string>;
        };
      };
    };

  it.each(ALL_FEATURE_KEYS)('%s is localized in both catalogues', (key: FeatureKey) => {
    for (const locale of ['en', 'fr'] as const) {
      const siteFeatures = catalogue(locale).backoffice.siteFeatures;
      expect(typeof siteFeatures.features[key]).toBe('string');
      expect(siteFeatures.features[key].length).toBeGreaterThan(0);
      expect(typeof siteFeatures.featureDescriptions[key]).toBe('string');
      expect(siteFeatures.featureDescriptions[key].length).toBeGreaterThan(0);
    }
  });
});

describe('parseSiteFeatures', () => {
  it('is null for a body that is not a settings object', () => {
    for (const junk of [null, [], 'oops', 7]) expect(parseSiteFeatures(junk)).toBeNull();
  });

  it('reads a stored document over the defaults', () => {
    const config = parseSiteFeatures({ sections: { lightbox: false } });
    expect(config?.sections.lightbox).toBe(false);
    expect(config?.sections.search).toBe(true);
    expect(config?.theme).toEqual(getDefaultThemeColors());
  });
});
