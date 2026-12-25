import { describe, expect, it } from 'vitest';

import {
  DEFAULT_MODEL_LABELS,
  getDefaultModelLabelsConfig,
  getModelLabel,
  normalizeModelLabels,
  parseModelLabels,
  pluralizeLabel,
  resolveModelLabel,
  safeLinkHref,
  type ModelLabelKey,
} from './model-labels';

describe('normalizeModelLabels', () => {
  it.each([undefined, {}])('returns the canonical defaults when input is %s', (input) => {
    expect(normalizeModelLabels(input)).toEqual(DEFAULT_MODEL_LABELS);
  });

  it('overrides only the keys explicitly provided', () => {
    const result = normalizeModelLabels({
      historicalItem: { en: 'Object', fr: 'Objet', de: 'Objekt' },
      catalogueNumber: { en: 'Cat #', fr: 'N° cat.', de: 'Katalognummer' },
    });
    expect(result.historicalItem).toEqual({
      en: 'Object',
      fr: 'Objet',
      de: 'Objekt',
    });
    expect(result.catalogueNumber).toEqual({
      en: 'Cat #',
      fr: 'N° cat.',
      de: 'Katalognummer',
    });
    // Untouched keys keep defaults
    expect(result.position).toEqual(DEFAULT_MODEL_LABELS.position);
    expect(result.appManuscripts).toEqual(DEFAULT_MODEL_LABELS.appManuscripts);
  });

  it('overrides one locale while keeping the other locale default', () => {
    const result = normalizeModelLabels({ historicalItem: { fr: 'Objet' } });
    expect(result.historicalItem).toEqual({
      en: DEFAULT_MODEL_LABELS.historicalItem.en,
      fr: 'Objet',
      de: DEFAULT_MODEL_LABELS.historicalItem.de,
    });
  });

  it('migrates a legacy plain-string value to both locales', () => {
    const result = normalizeModelLabels({
      historicalItem: 'Object' as unknown as Record<string, unknown>,
    });
    expect(result.historicalItem).toEqual({ en: 'Object', fr: 'Object', de: 'Object' });
  });

  it('trims whitespace around override values', () => {
    expect(
      normalizeModelLabels({ historicalItem: { en: '   Object   ', fr: '   Objet   ' } })
        .historicalItem
    ).toEqual({ en: 'Object', fr: 'Objet', de: DEFAULT_MODEL_LABELS.historicalItem.de });
  });

  it('falls back to the default for empty / whitespace-only strings', () => {
    const result = normalizeModelLabels({
      historicalItem: { en: '', fr: '   ', de: '' },
    });
    expect(result.historicalItem).toEqual(DEFAULT_MODEL_LABELS.historicalItem);
  });

  it('keeps a cleared footer line blank', () => {
    const blank = { en: '', fr: '', de: '' };
    expect(normalizeModelLabels({ footerLine2: blank }).footerLine2).toEqual(blank);
  });

  it('keeps home page text the admin emptied, and defaults only its missing locales', () => {
    const result = normalizeModelLabels({ homeQuote: { en: '', fr: '  ' } });
    expect(result.homeQuote).toEqual({ en: '', fr: '', de: DEFAULT_MODEL_LABELS.homeQuote.de });
    expect(result.homeHeroTitle).toEqual(DEFAULT_MODEL_LABELS.homeHeroTitle);
  });

  it('falls back to the default for non-object / non-string values (numbers, null)', () => {
    const result = normalizeModelLabels({
      historicalItem: 42 as unknown as Record<string, unknown>,
      catalogueNumber: null as unknown as Record<string, unknown>,
    });
    expect(result.historicalItem).toEqual(DEFAULT_MODEL_LABELS.historicalItem);
    expect(result.catalogueNumber).toEqual(DEFAULT_MODEL_LABELS.catalogueNumber);
  });

  it('does not include keys not in DEFAULT_MODEL_LABELS even if supplied', () => {
    const result = normalizeModelLabels({
      historicalItem: { en: 'Object', fr: 'Objet', de: 'Objekt' },
      // @ts-expect-error — testing runtime behavior
      bogusKey: 'should be ignored',
    });
    expect(Object.keys(result)).toEqual(Object.keys(DEFAULT_MODEL_LABELS));
  });
});

describe('getDefaultModelLabelsConfig', () => {
  it('returns a fresh labels object that callers can mutate without affecting defaults', () => {
    const a = getDefaultModelLabelsConfig();
    const b = getDefaultModelLabelsConfig();
    expect(a.labels).not.toBe(b.labels);
    a.labels.historicalItem = { en: 'mutated', fr: 'mutated', de: 'mutated' };
    expect(b.labels.historicalItem).toEqual(DEFAULT_MODEL_LABELS.historicalItem);
  });

  it('matches DEFAULT_MODEL_LABELS for every key', () => {
    const cfg = getDefaultModelLabelsConfig();
    for (const key of Object.keys(DEFAULT_MODEL_LABELS) as ModelLabelKey[]) {
      expect(cfg.labels[key]).toEqual(DEFAULT_MODEL_LABELS[key]);
    }
  });
});

describe('resolveModelLabel', () => {
  it('returns the value for the requested locale', () => {
    expect(
      resolveModelLabel({ en: 'Manuscripts', fr: 'Manuscrits', de: 'Manuskripte' }, 'fr')
    ).toBe('Manuscrits');
  });

  it('falls back to English when the requested locale is empty', () => {
    expect(resolveModelLabel({ en: 'Manuscripts', fr: '', de: '' }, 'fr')).toBe('Manuscripts');
  });
});

describe('getModelLabel', () => {
  const { labels } = getDefaultModelLabelsConfig();
  labels.homeQuote = { en: 'Quote', fr: '', de: 'Zitat' };
  labels.homeAboutUrl = { en: '/about/project', fr: '', de: '' };

  it('leaves home page text empty in the language it was emptied in', () => {
    expect(getModelLabel(labels, 'homeQuote', 'fr')).toBe('');
    expect(getModelLabel(labels, 'homeQuote', 'de')).toBe('Zitat');
  });

  it('still uses the English link where a language has none', () => {
    expect(getModelLabel(labels, 'homeAboutUrl', 'fr')).toBe('/about/project');
  });
});

describe('pluralizeLabel', () => {
  it('does not add an English ending in other languages', () => {
    expect(pluralizeLabel('Katalognummer', 'de')).toBe('Katalognummern');
    expect(pluralizeLabel('Numéro de catalogue', 'fr')).toBe('Numéros de catalogue');
    expect(pluralizeLabel('Cote', 'fr')).toBe('Cote');
  });

  it('appends "s" for the simple case', () => {
    expect(pluralizeLabel('Manuscript')).toBe('Manuscripts');
    expect(pluralizeLabel('Item')).toBe('Items');
  });

  it('uses "ies" for words ending in consonant + y', () => {
    expect(pluralizeLabel('City')).toBe('Cities');
    expect(pluralizeLabel('Country')).toBe('Countries');
  });

  it('uses "s" (not "ies") for words ending in vowel + y', () => {
    expect(pluralizeLabel('Day')).toBe('Days');
    expect(pluralizeLabel('Boy')).toBe('Boys');
  });

  it('uses "es" for words ending in s, x, z, ch, sh', () => {
    expect(pluralizeLabel('Box')).toBe('Boxes');
    expect(pluralizeLabel('Bus')).toBe('Buses');
    expect(pluralizeLabel('Buzz')).toBe('Buzzes');
    expect(pluralizeLabel('Church')).toBe('Churches');
    expect(pluralizeLabel('Bush')).toBe('Bushes');
  });

  it('matches the plural suffix casing to an all-caps label', () => {
    expect(pluralizeLabel('CITY')).toBe('CITIES');
    expect(pluralizeLabel('BOX')).toBe('BOXES');
  });
});

describe('safeLinkHref', () => {
  it('keeps site paths and http(s) URLs', () => {
    expect(safeLinkHref(' /about/project ')).toBe('/about/project');
    expect(safeLinkHref('https://example.org/about')).toBe('https://example.org/about');
  });

  it('treats an unset link as no link', () => {
    expect(safeLinkHref('')).toBeNull();
    expect(safeLinkHref('   ')).toBeNull();
  });

  it('drops script, protocol-relative and relative targets', () => {
    expect(safeLinkHref('javascript:alert(1)')).toBeNull();
    expect(safeLinkHref('//evil.example')).toBeNull();
    expect(safeLinkHref('/\\evil.example')).toBeNull();
    expect(safeLinkHref('about/project')).toBeNull();
  });
});

describe('parseModelLabels', () => {
  it('reads the stored labels over the defaults', () => {
    const config = parseModelLabels({ labels: { siteTitle: { en: 'MoA', fr: 'MoA', de: 'MoA' } } });
    expect(config?.labels.siteTitle).toEqual({ en: 'MoA', fr: 'MoA', de: 'MoA' });
    expect(config?.labels.appManuscripts).toEqual(DEFAULT_MODEL_LABELS.appManuscripts);
  });

  it('names the item date Text Date while the site has stored no name for it', () => {
    const config = parseModelLabels({ labels: { siteTitle: { en: 'MoA', fr: 'MoA', de: 'MoA' } } });
    expect(config?.labels.fieldItemDate).toEqual({
      en: 'Text Date',
      fr: 'Date du texte',
      de: 'Datum des Textes',
    });
  });

  it("reads the site's own name for the item date", () => {
    const name = { en: 'Manuscript Date', fr: 'Date du manuscrit', de: 'Datum der Handschrift' };
    expect(parseModelLabels({ labels: { fieldItemDate: name } })?.labels.fieldItemDate).toEqual(
      name
    );
  });

  it('is null when nothing is stored, so defaults are never passed off as stored labels', () => {
    for (const body of [{ labels: {} }, { labels: [] }, {}, null]) {
      expect(parseModelLabels(body)).toBeNull();
    }
  });
});
