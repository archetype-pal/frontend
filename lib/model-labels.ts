export type ModelLabelKey =
  | 'historicalItem'
  | 'catalogueNumber'
  | 'position'
  | 'date'
  | 'appManuscripts'
  | 'fieldHairType'
  | 'fieldShelfmark'
  | 'fieldDateMinWeight'
  | 'fieldDateMaxWeight'
  | 'fieldItemDate'
  // Search result-category tab labels. The "Manuscripts" category reuses
  // `appManuscripts` (it is the site-wide manuscripts label); the rest get
  // their own keys so each search tab can be renamed independently.
  | 'searchCategoryImages'
  | 'searchCategoryScribes'
  | 'searchCategoryHands'
  | 'searchCategoryGraphs'
  | 'searchCategoryTexts'
  | 'searchCategoryClauses'
  | 'searchCategoryPeople'
  | 'searchCategoryPlaces'
  // General site branding, shown in the header and footer.
  | 'siteTitle'
  | 'siteTagline'
  | 'footerLine1'
  | 'footerLine2'
  | 'footerBottomLine'
  | 'siteDescription'
  // Home page copy and links. Project-specific, so each deployment edits them
  // in the backoffice instead of the source (archetype-pal/frontend#183).
  | 'homeHeroEyebrow'
  | 'homeHeroTitle'
  | 'homeHeroTitleEmphasis'
  | 'homeHeroSubtitle'
  | 'homeAboutUrl'
  | 'homeCardManuscriptsTitle'
  | 'homeCardManuscriptsDesc'
  | 'homeCardHandsTitle'
  | 'homeCardHandsDesc'
  | 'homeCardContextTitle'
  | 'homeCardContextDesc'
  | 'homeContextUrl'
  | 'homeQuote'
  | 'homeQuoteLinkLabel';

export type ModelLabelLocale = 'en' | 'fr' | 'de';

export type LocalizedLabel = {
  en: string;
  fr: string;
  de: string;
};

export type ModelLabelsConfig = {
  labels: Record<ModelLabelKey, LocalizedLabel>;
};

export const DEFAULT_MODEL_LABELS: Record<ModelLabelKey, LocalizedLabel> = {
  historicalItem: { en: 'Historical Item', fr: 'Objet historique', de: 'Historisches Objekt' },
  catalogueNumber: { en: 'Catalogue Number', fr: 'Numéro de catalogue', de: 'Katalognummer' },
  position: { en: 'Position', fr: 'Position', de: 'Position' },
  date: { en: 'Date', fr: 'Date', de: 'Datum' },
  appManuscripts: { en: 'Manuscripts', fr: 'Manuscrits', de: 'Manuskripte' },
  fieldHairType: { en: 'Hair Type', fr: 'Type de poil', de: 'Haartyp' },
  fieldShelfmark: { en: 'Shelfmark', fr: 'Cote', de: 'Signatur' },
  fieldDateMinWeight: { en: 'Minimum weight', fr: 'Poids minimum', de: 'Mindestgewicht' },
  fieldDateMaxWeight: { en: 'Maximum weight', fr: 'Poids maximum', de: 'Höchstgewicht' },
  fieldItemDate: { en: 'Text Date', fr: 'Date du texte', de: 'Datum des Textes' },
  searchCategoryImages: { en: 'Images', fr: 'Images', de: 'Bilder' },
  searchCategoryScribes: { en: 'Scribes', fr: 'Copistes', de: 'Schreiber' },
  searchCategoryHands: { en: 'Hands', fr: 'Mains', de: 'Hände' },
  searchCategoryGraphs: { en: 'Graphs', fr: 'Graphes', de: 'Grapheme' },
  searchCategoryTexts: { en: 'Texts', fr: 'Textes', de: 'Texte' },
  searchCategoryClauses: { en: 'Clauses', fr: 'Clauses', de: 'Klauseln' },
  searchCategoryPeople: { en: 'People', fr: 'Personnes', de: 'Personen' },
  searchCategoryPlaces: { en: 'Places', fr: 'Lieux', de: 'Orte' },
  siteTitle: { en: 'Archetype', fr: 'Archetype', de: 'Archetype' },
  // Empty means "hidden": an editor can clear the tagline or a footer line.
  siteTagline: { en: '', fr: '', de: '' },
  footerLine1: { en: '', fr: '', de: '' },
  footerLine2: { en: '', fr: '', de: '' },
  footerBottomLine: { en: '', fr: '', de: '' },
  // Project-neutral fallbacks: the backend seeds each deployment's own copy
  // (0017_sitelabel_home_page_copy), so these only show when a row is missing.
  siteDescription: {
    en: 'A resource for the study of the contents, script and physical appearance of manuscripts.',
    fr: "Une ressource pour l'étude du contenu, de l'écriture et de l'aspect physique des manuscrits.",
    de: 'Eine Ressource zur Erforschung von Inhalt, Schrift und äußerem Erscheinungsbild von Handschriften.',
  },
  homeHeroEyebrow: {
    en: 'Digital palaeography',
    fr: 'Paléographie numérique',
    de: 'Digitale Paläographie',
  },
  homeHeroTitle: { en: 'Welcome to', fr: 'Bienvenue sur', de: 'Willkommen bei' },
  homeHeroTitleEmphasis: { en: 'Archetype', fr: 'Archetype', de: 'Archetype' },
  homeHeroSubtitle: {
    en: 'A resource for the study of the contents, script and physical appearance of manuscripts.',
    fr: "Une ressource pour l'étude du contenu, de l'écriture et de l'aspect physique des manuscrits.",
    de: 'Eine Ressource zur Erforschung von Inhalt, Schrift und äußerem Erscheinungsbild von Handschriften.',
  },
  // Link targets: empty means "no link", and the button/card/link is hidden.
  homeAboutUrl: { en: '', fr: '', de: '' },
  homeCardManuscriptsTitle: { en: 'Manuscripts', fr: 'Manuscrits', de: 'Handschriften' },
  homeCardManuscriptsDesc: {
    en: 'Browse and search the manuscripts of the collection.',
    fr: 'Parcourez et recherchez les manuscrits de la collection.',
    de: 'Durchsuchen Sie die Handschriften der Sammlung.',
  },
  homeCardHandsTitle: { en: 'Scribal Hands', fr: 'Mains scribes', de: 'Schreiberhände' },
  homeCardHandsDesc: {
    en: 'Explore the handwriting of the scribes and trace connections between documents.',
    fr: "Explorez l'écriture des scribes et tracez les connexions entre les documents.",
    de: 'Erforschen Sie die Handschrift der Schreiber und verfolgen Sie Verbindungen zwischen Dokumenten.',
  },
  homeCardContextTitle: {
    en: 'Historical Context',
    fr: 'Contexte historique',
    de: 'Historischer Kontext',
  },
  homeCardContextDesc: {
    en: 'Learn about the historical background of the collection.',
    fr: 'Découvrez le contexte historique de la collection.',
    de: 'Erfahren Sie mehr über den historischen Hintergrund der Sammlung.',
  },
  homeContextUrl: { en: '', fr: '', de: '' },
  homeQuote: {
    en: 'Images, annotations and descriptions of manuscripts, brought together for the study of script.',
    fr: "Images, annotations et descriptions de manuscrits, réunies pour l'étude de l'écriture.",
    de: 'Bilder, Annotationen und Beschreibungen von Handschriften, vereint für die Erforschung der Schrift.',
  },
  homeQuoteLinkLabel: {
    en: 'Read more about the historical context',
    fr: 'En savoir plus sur le contexte historique',
    de: 'Mehr über den historischen Kontext lesen',
  },
};

/**
 * A link label as an `href`, or null when it is unset or not a site-relative
 * path / http(s) URL — mirrors the backend's PUT validation, so a value that
 * slipped past it (or predates it) is dropped rather than rendered.
 */
export function safeLinkHref(value: string): string | null {
  const href = value.trim();
  if (!href) return null;
  // Browsers read `/\host` like `//host`, a protocol-relative URL.
  if (href.startsWith('/')) return /^\/[/\\]/.test(href) ? null : href;
  return /^https?:\/\//i.test(href) ? href : null;
}

/**
 * Home page text the admin may empty to hide the block showing it. Every other
 * label needs a name, so its blank falls back to the default, and a blank link
 * falls back to the English one.
 */
export function isHideableLabel(key: ModelLabelKey): boolean {
  return key.startsWith('home') && !key.endsWith('Url');
}

export function normalizeLocalizedValue(
  value: unknown,
  fallback: LocalizedLabel,
  keepBlank = false
): LocalizedLabel {
  // Pre-i18n config files stored a single string shown to every locale. Seed
  // both languages from it so an existing customization survives the upgrade
  // instead of reverting to the English default for French visitors.
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed ? { en: trimmed, fr: trimmed, de: trimmed } : fallback;
  }

  if (!value || typeof value !== 'object') return fallback;

  const partial = value as Partial<Record<ModelLabelLocale, unknown>>;
  const read = (locale: ModelLabelLocale) => {
    const text = partial[locale];
    if (typeof text !== 'string') return fallback[locale];
    return text.trim() || (keepBlank ? '' : fallback[locale]);
  };
  return { en: read('en'), fr: read('fr'), de: read('de') };
}

export function normalizeModelLabels(
  labels: Partial<Record<ModelLabelKey, unknown>> | undefined
): Record<ModelLabelKey, LocalizedLabel> {
  const normalized = {} as Record<ModelLabelKey, LocalizedLabel>;

  for (const key of Object.keys(DEFAULT_MODEL_LABELS) as ModelLabelKey[]) {
    normalized[key] = normalizeLocalizedValue(
      labels?.[key],
      DEFAULT_MODEL_LABELS[key],
      isHideableLabel(key)
    );
  }

  return normalized;
}

export function getDefaultModelLabelsConfig(): ModelLabelsConfig {
  return {
    labels: Object.fromEntries(
      (Object.keys(DEFAULT_MODEL_LABELS) as ModelLabelKey[]).map((key) => [
        key,
        { ...DEFAULT_MODEL_LABELS[key] },
      ])
    ) as Record<ModelLabelKey, LocalizedLabel>,
  };
}

export function resolveModelLabel(label: LocalizedLabel, locale: ModelLabelLocale): string {
  return label[locale] || label.en;
}

/** The text to show for `key`; a hideable label emptied in `locale` stays empty. */
export function getModelLabel(
  labels: ModelLabelsConfig['labels'],
  key: ModelLabelKey,
  locale: ModelLabelLocale
): string {
  return isHideableLabel(key) ? labels[key][locale] : resolveModelLabel(labels[key], locale);
}

/** Plurals of the shipped labels, where no simple rule makes them. */
const PLURALS: Record<'fr' | 'de', Record<string, string>> = {
  fr: {
    'Objet historique': 'Objets historiques',
    'Numéro de catalogue': 'Numéros de catalogue',
    Position: 'Positions',
    Date: 'Dates',
  },
  de: {
    'Historisches Objekt': 'Historische Objekte',
    Katalognummer: 'Katalognummern',
    Position: 'Positionen',
    Datum: 'Daten',
  },
};

/** English follows its rules. In other languages a label that a site has reworded stays as it is. */
export function pluralizeLabel(label: string, locale: ModelLabelLocale = 'en'): string {
  if (locale !== 'en') return PLURALS[locale][label] ?? label;
  // Match the suffix's casing to the character it replaces/follows so an all-caps
  // or stylised label keeps a consistent case (e.g. 'CITY' -> 'CITIES', not 'CITies').
  if (/[^aeiou]y$/i.test(label)) {
    const isUpper = label.slice(-1) === label.slice(-1).toUpperCase();
    return `${label.slice(0, -1)}${isUpper ? 'IES' : 'ies'}`;
  }
  if (/(s|x|z|ch|sh)$/i.test(label)) {
    const isUpper = label.slice(-1) === label.slice(-1).toUpperCase();
    return `${label}${isUpper ? 'ES' : 'es'}`;
  }
  const isUpper = label.length > 0 && label.slice(-1) === label.slice(-1).toUpperCase();
  return `${label}${isUpper ? 'S' : 's'}`;
}

/** Where Django keeps the labels: public GET, superuser PUT of only the keys sent. */
export const SITE_LABELS_PATH = '/api/v1/site-labels/';

/**
 * The stored labels of a `{ labels: {...} }` body over the defaults, or null
 * when it carries none: an empty map is not a stored set of labels, and the
 * editor must not show defaults as if they were.
 */
export function parseModelLabels(raw: unknown): ModelLabelsConfig | null {
  const labels = (raw as { labels?: unknown } | null)?.labels;
  if (!labels || typeof labels !== 'object' || Array.isArray(labels)) return null;
  if (!Object.keys(labels).length) return null;
  return { labels: normalizeModelLabels(labels as Partial<Record<ModelLabelKey, unknown>>) };
}
