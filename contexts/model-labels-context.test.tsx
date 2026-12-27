import * as React from 'react';
import { render, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  DEFAULT_MODEL_LABELS,
  getDefaultModelLabelsConfig,
  type ModelLabelLocale,
  type ModelLabelsConfig,
} from '@/lib/model-labels';
import { ModelLabelsProvider, useModelLabels } from './model-labels-context';

function withProvider(initialConfig?: ModelLabelsConfig, locale?: ModelLabelLocale) {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return (
      <ModelLabelsProvider initialConfig={initialConfig} locale={locale}>
        {children}
      </ModelLabelsProvider>
    );
  };
}

const originalFetch = globalThis.fetch;

beforeEach(() => {
  globalThis.fetch = vi.fn(
    async () =>
      new Response(JSON.stringify(getDefaultModelLabelsConfig()), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
  ) as typeof fetch;
});

afterEach(() => {
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

describe('useModelLabels (without provider)', () => {
  it('throws an explicit error', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => renderHook(() => useModelLabels())).toThrow(
      /useModelLabels must be used within a ModelLabelsProvider/
    );
    spy.mockRestore();
  });
});

describe('ModelLabelsProvider with initialConfig', () => {
  it('uses the supplied config and skips the fetch', () => {
    const cfg = getDefaultModelLabelsConfig();
    cfg.labels.appManuscripts = { en: 'Charters', fr: 'Chartes', de: 'Urkunden' };
    const { result } = renderHook(() => useModelLabels(), { wrapper: withProvider(cfg) });
    expect(result.current.config).toBe(cfg);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('getLabel returns the overridden value for the active locale', () => {
    const cfg = getDefaultModelLabelsConfig();
    cfg.labels.appManuscripts = { en: 'Charters', fr: 'Chartes', de: 'Urkunden' };
    const { result } = renderHook(() => useModelLabels(), { wrapper: withProvider(cfg) });
    expect(result.current.getLabel('appManuscripts')).toBe('Charters');

    const { result: frResult } = renderHook(() => useModelLabels(), {
      wrapper: withProvider(cfg, 'fr'),
    });
    expect(frResult.current.getLabel('appManuscripts')).toBe('Chartes');

    const { result: deResult } = renderHook(() => useModelLabels(), {
      wrapper: withProvider(cfg, 'de'),
    });
    expect(deResult.current.getLabel('appManuscripts')).toBe('Urkunden');
  });

  it('getLabel returns the value for a requested locale', () => {
    const cfg = getDefaultModelLabelsConfig();
    cfg.labels.fieldItemDate = { en: 'Document Date', fr: 'Date du document', de: 'Datum' };
    const { result } = renderHook(() => useModelLabels(), { wrapper: withProvider(cfg, 'fr') });

    expect(result.current.getLabel('fieldItemDate')).toBe('Date du document');
    expect(result.current.getLabel('fieldItemDate', 'en')).toBe('Document Date');
  });

  it('getLabel falls back to English when the French value is blank', () => {
    const cfg = getDefaultModelLabelsConfig();
    cfg.labels.appManuscripts = { en: 'Charters', fr: '', de: '' };
    const { result } = renderHook(() => useModelLabels(), { wrapper: withProvider(cfg, 'fr') });
    expect(result.current.getLabel('appManuscripts')).toBe('Charters');
  });

  it('getLabel falls back to the default when the key is missing in config.labels', () => {
    const cfg = getDefaultModelLabelsConfig();
    // @ts-expect-error — testing runtime fallback when a key disappears
    delete cfg.labels.position;
    const { result } = renderHook(() => useModelLabels(), { wrapper: withProvider(cfg) });
    expect(result.current.getLabel('position')).toBe(DEFAULT_MODEL_LABELS.position.en);
  });

  it('getPluralLabel pluralizes the resolved label', () => {
    const cfg = getDefaultModelLabelsConfig();
    cfg.labels.appManuscripts = { en: 'Charter', fr: 'Charte', de: 'Urkunde' };
    const { result } = renderHook(() => useModelLabels(), { wrapper: withProvider(cfg) });
    expect(result.current.getPluralLabel('appManuscripts')).toBe('Charters');
  });

  it('getPluralLabel handles ies / es rules transitively', () => {
    const cfg = getDefaultModelLabelsConfig();
    cfg.labels.historicalItem = { en: 'City', fr: 'Ville', de: 'Stadt' };
    cfg.labels.catalogueNumber = { en: 'Box', fr: 'Boîte', de: 'Kiste' };
    const { result } = renderHook(() => useModelLabels(), { wrapper: withProvider(cfg) });
    expect(result.current.getPluralLabel('historicalItem')).toBe('Cities');
    expect(result.current.getPluralLabel('catalogueNumber')).toBe('Boxes');
  });
});

describe('ModelLabelsProvider without initialConfig', () => {
  it('uses defaults synchronously and never fetches (config is SSR-provided)', () => {
    const { result } = renderHook(() => useModelLabels(), { wrapper: withProvider() });
    expect(result.current.config).toEqual(getDefaultModelLabelsConfig());
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });
});

describe('ModelLabelsProvider sync with replaced initialConfig prop', () => {
  it('adopts a new initialConfig when the prop reference changes (e.g. router.refresh)', () => {
    const cfgA = getDefaultModelLabelsConfig();
    cfgA.labels.appManuscripts = { en: 'A', fr: 'A', de: 'A' };
    const cfgB = getDefaultModelLabelsConfig();
    cfgB.labels.appManuscripts = { en: 'B', fr: 'B', de: 'B' };

    const probeRef = React.createRef<{ value: ReturnType<typeof useModelLabels> | null }>();
    const Probe = React.forwardRef<{ value: ReturnType<typeof useModelLabels> | null }>(
      function Probe(_props, ref) {
        const value = useModelLabels();
        React.useImperativeHandle(ref, () => ({ value }), [value]);
        return null;
      }
    );

    function Holder({ cfg }: { cfg: ModelLabelsConfig }) {
      return (
        <ModelLabelsProvider initialConfig={cfg}>
          <Probe ref={probeRef} />
        </ModelLabelsProvider>
      );
    }

    const { rerender } = render(<Holder cfg={cfgA} />);
    expect(probeRef.current?.value?.getLabel('appManuscripts')).toBe('A');

    rerender(<Holder cfg={cfgB} />);
    expect(probeRef.current?.value?.getLabel('appManuscripts')).toBe('B');
  });

  it('getPluralLabel follows the language of the site', () => {
    const { result } = renderHook(() => useModelLabels(), {
      wrapper: withProvider(getDefaultModelLabelsConfig(), 'de'),
    });
    expect(result.current.getPluralLabel('catalogueNumber')).toBe('Katalognummern');
  });
});
