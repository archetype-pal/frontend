'use client';

import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';
import {
  getDefaultModelLabelsConfig,
  getModelLabel,
  pluralizeLabel,
  type ModelLabelKey,
  type ModelLabelLocale,
  type ModelLabelsConfig,
} from '@/lib/model-labels';

type ModelLabelsContextValue = {
  config: ModelLabelsConfig;
  getLabel: (key: ModelLabelKey, locale?: ModelLabelLocale) => string;
  getPluralLabel: (key: ModelLabelKey) => string;
};

const ModelLabelsContext = createContext<ModelLabelsContextValue | null>(null);

export function ModelLabelsProvider({
  children,
  initialConfig,
  locale = 'en',
}: {
  children: ReactNode;
  initialConfig?: ModelLabelsConfig;
  locale?: ModelLabelLocale;
}) {
  const defaults = useMemo(() => getDefaultModelLabelsConfig(), []);
  // Config is provided by the server (SSR) in production; the bare-provider
  // fallback to defaults keeps the provider usable standalone (e.g. in tests).
  const config = initialConfig ?? defaults;

  const getLabel = useCallback(
    (key: ModelLabelKey, labelLocale: ModelLabelLocale = locale) =>
      getModelLabel(config.labels[key] ? config.labels : defaults.labels, key, labelLocale),
    [config, defaults, locale]
  );
  const getPluralLabel = useCallback(
    (key: ModelLabelKey) => pluralizeLabel(getLabel(key), locale),
    [getLabel, locale]
  );

  const value = useMemo<ModelLabelsContextValue>(
    () => ({
      config,
      getLabel,
      getPluralLabel,
    }),
    [config, getLabel, getPluralLabel]
  );

  return <ModelLabelsContext.Provider value={value}>{children}</ModelLabelsContext.Provider>;
}

export function useModelLabels() {
  const ctx = useContext(ModelLabelsContext);
  if (!ctx) {
    throw new Error('useModelLabels must be used within a ModelLabelsProvider');
  }
  return ctx;
}
