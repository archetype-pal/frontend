import type { TextDisplayMode } from '@/types/annotation-viewer';
import { isRecord } from './is-record';
import {
  getDefaultVisibleColumns,
  getDefaultVisibleFacets,
  SEARCH_RESULT_TYPES,
  type ResultType,
} from './search-types';

export type SectionKey =
  | 'search'
  | 'collection'
  | 'lightbox'
  | 'compare'
  | 'news'
  | 'blogs'
  | 'featureArticles'
  | 'events'
  | 'about';

/**
 * An admin-created menu heading (a `MenuHeading` in the backend) placed in the
 * nav order next to the built-in sections. Its slug is immutable on the
 * backend, so the key stays valid for the heading's lifetime.
 */
export type HeadingNavKey = `heading:${string}`;

/** One entry of the top-level nav order: a built-in section or a custom heading. */
export type NavKey = SectionKey | HeadingNavKey;

const HEADING_NAV_KEY_RE = /^heading:[a-z0-9_-]+$/;

function headingNavKey(slug: string): HeadingNavKey {
  return `heading:${slug}`;
}

export function isHeadingNavKey(key: string): key is HeadingNavKey {
  return HEADING_NAV_KEY_RE.test(key);
}

/** The heading slug a `heading:<slug>` key refers to. */
export function headingSlugFromNavKey(key: HeadingNavKey): string {
  return key.slice('heading:'.length);
}

/**
 * Admin-controlled flags for optional site *features* — as opposed to
 * `SectionKey`, which is a top-level navigation entry (labelled, drag-sortable,
 * routed). A feature flag hides a surface inside pages that keep existing; it
 * never appears in the nav and has no ordering. Add flags to this union (plus
 * `ALL_FEATURE_KEYS` and the two metadata maps below) as more surfaces become
 * optional.
 */
export type FeatureKey = 'manuscriptDescriptions';

export type SearchCategoryConfig = {
  enabled: boolean;
  visibleColumns: string[];
  visibleFacets: string[];
  /** Clauses only: which of a clause's texts the results show. Absent = both. */
  textDisplay?: TextDisplayMode;
};

/**
 * The brand colours a super admin can repaint from `UI customization`: the
 * main brand colour (buttons, active nav — CSS `--primary` / `--ring`), the
 * colour drawn on top of it (`--primary-foreground`), the secondary/highlight
 * colour (`--accent`, used for badges and call-outs), and the two rows of the
 * site header — the title/tagline row and the navigation row below it — each
 * with its own background and text colour so a deployment can, e.g., run a
 * light title row over a dark nav row (see archetype-pal/frontend#103).
 */
export type ThemeColors = {
  primaryColor: string;
  primaryForegroundColor: string;
  accentColor: string;
  titleBarBackgroundColor: string;
  titleBarTextColor: string;
  navBarBackgroundColor: string;
  navBarTextColor: string;
};

/** The instance logo shown at the top of the header's title row. */
export type BrandingConfig = {
  logoUrl: string;
};

export type SiteFeaturesConfig = {
  sections: Record<SectionKey, boolean>;
  sectionOrder: NavKey[];
  features: Record<FeatureKey, boolean>;
  searchCategories: Record<ResultType, SearchCategoryConfig>;
  theme: ThemeColors;
  branding: BrandingConfig;
};

type SearchCategoryFlags = Partial<Record<ResultType, { enabled?: boolean }>>;

export type SearchCategoryConfigOwner = {
  searchCategories: SearchCategoryFlags;
};

/** Order matters: this is the default nav order, and it must match the backend
 *  seed (`0010_seed_site_features.py`) and `config/site-features.json`. */
export const ALL_SECTION_KEYS: SectionKey[] = [
  'search',
  'lightbox',
  'collection',
  'compare',
  'blogs',
  'featureArticles',
  'about',
  'news',
  'events',
];

export const ALL_FEATURE_KEYS: FeatureKey[] = ['manuscriptDescriptions'];

/**
 * Fold an untrusted `features` object (parsed config file, or a PUT payload)
 * onto a base map: only known keys with boolean values are applied, so unknown
 * keys never reach disk and a malformed value can't turn a flag into a string.
 * Anything that isn't a plain object leaves `base` untouched — which is what
 * keeps an omitted `features` key (an older client, or a config file written
 * before the flag existed) from wiping the admin's choices.
 */
export function mergeFeatureFlags(
  base: Record<FeatureKey, boolean>,
  incoming: unknown
): Record<FeatureKey, boolean> {
  const merged = { ...base };
  if (incoming == null || typeof incoming !== 'object' || Array.isArray(incoming)) return merged;
  const source = incoming as Record<string, unknown>;
  for (const key of ALL_FEATURE_KEYS) {
    const value = source[key];
    if (typeof value === 'boolean') merged[key] = value;
  }
  return merged;
}

/**
 * Flags default to ON. A flag is introduced for a feature that already ships,
 * so the default has to reproduce today's behaviour exactly: the surface stays
 * visible on deploy (the persisted config has no `features` key yet) and only
 * disappears when an admin deliberately turns it off.
 */
export function getDefaultFeatures(): Record<FeatureKey, boolean> {
  return Object.fromEntries(ALL_FEATURE_KEYS.map((k) => [k, true])) as Record<FeatureKey, boolean>;
}

const THEME_COLOR_KEYS: (keyof ThemeColors)[] = [
  'primaryColor',
  'primaryForegroundColor',
  'accentColor',
  'titleBarBackgroundColor',
  'titleBarTextColor',
  'navBarBackgroundColor',
  'navBarTextColor',
];

const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;

export function isValidHexColor(value: string): boolean {
  return HEX_COLOR_RE.test(value);
}

// The hardcoded `:root` values in globals.css — the MoA look this app shipped
// with before any deployment or admin could change it. The two header rows
// default to the same primary/foreground pair, matching the single-colour
// header this app rendered before the rows could be repainted separately.
const ROOT_THEME_COLORS: ThemeColors = {
  primaryColor: '#075783',
  primaryForegroundColor: '#faf8f5',
  accentColor: '#f59f0a',
  titleBarBackgroundColor: '#075783',
  titleBarTextColor: '#faf8f5',
  navBarBackgroundColor: '#075783',
  navBarTextColor: '#faf8f5',
};

/**
 * The theme an admin sees the first time they open `UI customization` — before
 * they've saved anything, or on a deployment whose backend predates this
 * field. It reproduces the hardcoded globals.css colours exactly (same
 * backward-compat rule as `getDefaultFeatures`), which is also what the
 * backend seeds for every deployment. Once an admin saves a theme, the
 * persisted value always wins; "Reset" brings the site back to this palette.
 */
export function getDefaultThemeColors(): ThemeColors {
  return { ...ROOT_THEME_COLORS };
}

/**
 * Fold an untrusted `theme` object onto a base palette: only known keys with a
 * valid `#rrggbb` value are applied, mirroring `mergeFeatureFlags` — an
 * omitted or malformed value keeps `base` untouched instead of turning a
 * brand colour into `undefined` or an unparsable string.
 */
export function mergeThemeColors(base: ThemeColors, incoming: unknown): ThemeColors {
  const merged = { ...base };
  if (incoming == null || typeof incoming !== 'object' || Array.isArray(incoming)) return merged;
  const source = incoming as Record<string, unknown>;
  for (const key of THEME_COLOR_KEYS) {
    const value = source[key];
    if (typeof value === 'string' && HEX_COLOR_RE.test(value)) merged[key] = value;
  }
  return merged;
}

/** Whether any field of a draft `ThemeColors` fails the hex format — used to
 *  block Save rather than let the PUT route silently drop it. */
export function hasInvalidThemeColor(theme: ThemeColors): boolean {
  return THEME_COLOR_KEYS.some((key) => !isValidHexColor(theme[key]));
}

/** No logo until an admin sets one — the header renders the site title alone, same as today. */
export function getDefaultBranding(): BrandingConfig {
  return { logoUrl: '' };
}

/**
 * Fold an untrusted `branding` object onto a base value, mirroring
 * `mergeThemeColors`: only a string `logoUrl` is applied, so an omitted or
 * malformed value keeps `base` untouched rather than clearing the logo.
 */
export function mergeBranding(base: BrandingConfig, incoming: unknown): BrandingConfig {
  const merged = { ...base };
  if (incoming == null || typeof incoming !== 'object' || Array.isArray(incoming)) return merged;
  const source = incoming as Record<string, unknown>;
  if (typeof source.logoUrl === 'string') merged.logoUrl = source.logoUrl.trim();
  return merged;
}

export function getEnabledSearchCategories(config: SearchCategoryConfigOwner): ResultType[] {
  return SEARCH_RESULT_TYPES.filter((type) => config.searchCategories[type]?.enabled !== false);
}

export function isSearchCategoryEnabled(
  config: SearchCategoryConfigOwner,
  type: ResultType
): boolean {
  return config.searchCategories[type]?.enabled !== false;
}

export function getDefaultSearchCategory(config: SearchCategoryConfigOwner): ResultType | null {
  return getEnabledSearchCategories(config)[0] ?? null;
}

export function hasEnabledSearchCategory(config: SearchCategoryConfigOwner): boolean {
  return getEnabledSearchCategories(config).length > 0;
}

/**
 * Canonicalize a stored nav order: known built-in sections and well-formed
 * `heading:<slug>` keys are kept (first occurrence wins), anything else is
 * dropped, and missing built-in sections are appended in canonical order.
 * Whether a heading still exists isn't known here — `resolveNavOrder` does that.
 */
export function normalizeSectionOrder(order: readonly string[] | undefined): NavKey[] {
  const ordered: NavKey[] = [];
  const seen = new Set<string>();

  for (const key of order ?? []) {
    if (seen.has(key)) continue;
    if ((ALL_SECTION_KEYS as string[]).includes(key) || isHeadingNavKey(key)) {
      ordered.push(key as NavKey);
      seen.add(key);
    }
  }

  for (const key of ALL_SECTION_KEYS) {
    if (!seen.has(key)) {
      ordered.push(key);
    }
  }

  return ordered;
}

/**
 * The nav order against the headings that exist now: keys of deleted headings
 * are dropped, and headings the stored order doesn't mention yet (created since
 * the order was last saved) are appended at the end.
 */
export function resolveNavOrder(
  order: readonly string[] | undefined,
  headingSlugs: readonly string[]
): NavKey[] {
  const existing = new Set(headingSlugs);
  const resolved = normalizeSectionOrder(order).filter(
    (key) => !isHeadingNavKey(key) || existing.has(headingSlugFromNavKey(key))
  );
  const placed = new Set<string>(resolved);
  for (const slug of headingSlugs) {
    const key = headingNavKey(slug);
    if (!placed.has(key)) resolved.push(key);
  }
  return resolved;
}

const DEFAULT_COLUMNS: Record<ResultType, string[]> = Object.fromEntries(
  SEARCH_RESULT_TYPES.map((type) => [type, [...getDefaultVisibleColumns(type)]])
) as Record<ResultType, string[]>;

export function getDefaultConfig(): SiteFeaturesConfig {
  const sections = Object.fromEntries(ALL_SECTION_KEYS.map((k) => [k, true])) as Record<
    SectionKey,
    boolean
  >;

  const searchCategories = Object.fromEntries(
    SEARCH_RESULT_TYPES.map((type) => [
      type,
      {
        enabled: true,
        visibleColumns: [...DEFAULT_COLUMNS[type]],
        visibleFacets: getDefaultVisibleFacets(type),
      },
    ])
  ) as Record<ResultType, SearchCategoryConfig>;

  return {
    sections,
    sectionOrder: [...ALL_SECTION_KEYS],
    features: getDefaultFeatures(),
    searchCategories,
    theme: getDefaultThemeColors(),
    branding: getDefaultBranding(),
  };
}

/** Where Django keeps the settings: public GET, superuser PUT. */
export const SITE_FEATURES_PATH = '/api/v1/app-settings/';

/**
 * The stored settings read over the defaults, or null when `raw` is not a
 * settings object at all. Shared by the server reader and the backoffice
 * editor, so both see one shape.
 */
export function parseSiteFeatures(raw: unknown): SiteFeaturesConfig | null {
  // `null`, an array or a primitive would crash the `parsed.sections` read below.
  if (!isRecord(raw)) return null;
  const defaults = getDefaultConfig();
  const parsed = raw as Partial<SiteFeaturesConfig>;
  // Spreading a string or array into an object produces index-keyed entries
  // (e.g. {"0": "l", "1": "o"}), so anything that is not a plain object is
  // treated as missing and falls back to the defaults.
  const parsedSections = isRecord(parsed.sections) ? parsed.sections : {};
  const parsedCategories = isRecord(parsed.searchCategories) ? parsed.searchCategories : {};
  return {
    sections: { ...defaults.sections, ...parsedSections },
    sectionOrder: normalizeSectionOrder(parsed.sectionOrder),
    // An absent or unknown flag falls back to its default (enabled), so a
    // feature already shipped survives the deploy that introduces its flag.
    // Non-boolean values are dropped.
    features: mergeFeatureFlags(defaults.features, parsed.features),
    searchCategories: {
      ...defaults.searchCategories,
      ...Object.fromEntries(
        Object.entries(parsedCategories).map(([k, v]) => [
          k,
          {
            ...defaults.searchCategories[k as keyof typeof defaults.searchCategories],
            ...(isRecord(v) ? v : {}),
          },
        ])
      ),
    },
    // A config saved before the theme or the logo existed has no such key, so
    // it falls back to this deployment's defaults rather than `undefined`.
    theme: mergeThemeColors(defaults.theme, parsed.theme),
    branding: mergeBranding(defaults.branding, parsed.branding),
  };
}
