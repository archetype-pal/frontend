'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { Languages } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '@/contexts/auth-context';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  BackofficeErrorState,
  BackofficeLoadingState,
} from '@/components/backoffice/common/query-state';
import { UnsavedChangesBar } from '@/components/backoffice/common/unsaved-changes-bar';
import { useUnsavedGuard } from '@/hooks/backoffice/use-unsaved-guard';
import { useKeyboardShortcut } from '@/hooks/backoffice/use-keyboard-shortcut';
import {
  getDefaultModelLabelsConfig,
  isHideableLabel,
  parseModelLabels,
  SITE_LABELS_PATH,
  type LocalizedLabel,
  type ModelLabelKey,
  type ModelLabelLocale,
  type ModelLabelsConfig,
} from '@/lib/model-labels';
import { formatApiError } from '@/lib/backoffice/format-api-error';
import { backofficeGet, backofficePut } from '@/services/backoffice/api-client';

type LabelFieldMeta = {
  key: ModelLabelKey;
  title: string;
  description: string;
  /** Long copy gets a textarea instead of a single-line input. */
  multiline?: boolean;
};

const generalConfigFieldMeta: LabelFieldMeta[] = [
  {
    key: 'siteTitle',
    title: 'Site Title',
    description: 'The site name shown in the header, footer, and browser tab title.',
  },
  {
    key: 'siteTagline',
    title: 'Site Tagline',
    description:
      'The short strapline shown next to the site title in the header. An empty French or German field shows the English one; leave all three empty to hide it.',
  },
  {
    key: 'siteDescription',
    title: 'Site Description',
    description: 'The description search engines and link previews show for the site.',
    multiline: true,
  },
  {
    key: 'footerLine1',
    title: 'Footer: Line 1',
    description:
      'The first line of footer text. Write links as [text](https://example.org). Leave empty to hide it.',
    multiline: true,
  },
  {
    key: 'footerLine2',
    title: 'Footer: Line 2',
    description:
      'The second line of footer text. Write links as [text](https://example.org). Leave empty to hide it.',
    multiline: true,
  },
  {
    key: 'footerBottomLine',
    title: 'Footer: Bottom Line',
    description:
      'The copyright/attribution notice shown at the bottom of the footer. Write links as [text](https://example.org). Leave empty to hide it.',
    multiline: true,
  },
];

const fieldMeta: LabelFieldMeta[] = [
  {
    key: 'appManuscripts',
    title: 'App Name: Manuscripts',
    description: 'Label used for the manuscripts section across the site.',
  },
  {
    key: 'historicalItem',
    title: 'Historical Item',
    description: 'Label used for manuscript/object records.',
  },
  {
    key: 'catalogueNumber',
    title: 'Catalogue Number',
    description: 'Label used for catalogue number headings and table columns.',
  },
  {
    key: 'position',
    title: 'Position',
    description: 'Label used for annotation positions across the site.',
  },
  {
    key: 'date',
    title: 'Date',
    description: 'Label used in date management and date-related actions.',
  },
  {
    key: 'fieldHairType',
    title: 'Field: Hair Type',
    description: 'Display label for the historical-item hair type field.',
  },
  {
    key: 'fieldShelfmark',
    title: 'Field: Shelfmark',
    description: 'Display label for shelfmark fields and table columns across the site.',
  },
  {
    key: 'fieldDateMinWeight',
    title: 'Field: Date Minimum Weight',
    description: 'Display label for date lower-bound weight fields.',
  },
  {
    key: 'fieldDateMaxWeight',
    title: 'Field: Date Maximum Weight',
    description: 'Display label for date upper-bound weight fields.',
  },
  {
    key: 'fieldItemDate',
    title: 'Field: Item Date',
    description:
      "Display label for the item's date in search result columns, date filters, filter tags, Sort by and formatted exports. Exports use the English value.",
  },
];

// Search result-category tab labels. "Manuscripts" is intentionally absent — it
// reuses the "App Name: Manuscripts" label above so renaming it (e.g. to
// "Corpus") stays consistent everywhere the manuscripts label appears.
const searchCategoryFieldMeta: LabelFieldMeta[] = [
  {
    key: 'searchCategoryImages',
    title: 'Images',
    description: 'Label for the Images search-results tab.',
  },
  {
    key: 'searchCategoryScribes',
    title: 'Scribes',
    description: 'Label for the Scribes search-results tab.',
  },
  {
    key: 'searchCategoryHands',
    title: 'Hands',
    description: 'Label for the Hands search-results tab.',
  },
  {
    key: 'searchCategoryGraphs',
    title: 'Graphs',
    description: 'Label for the Graphs search-results tab.',
  },
  {
    key: 'searchCategoryTexts',
    title: 'Texts',
    description: 'Label for the Texts search-results tab.',
  },
  {
    key: 'searchCategoryClauses',
    title: 'Clauses',
    description: 'Label for the Clauses search-results tab.',
  },
  {
    key: 'searchCategoryPeople',
    title: 'People',
    description: 'Label for the People search-results tab.',
  },
  {
    key: 'searchCategoryPlaces',
    title: 'Places',
    description: 'Label for the Places search-results tab.',
  },
];

const homePageFieldMeta: LabelFieldMeta[] = [
  {
    key: 'homeHeroEyebrow',
    title: 'Hero: Eyebrow',
    description: 'The small line above the home page title (e.g. period and region).',
  },
  {
    key: 'homeHeroTitle',
    title: 'Hero: Title',
    description: 'The first line of the home page title.',
  },
  {
    key: 'homeHeroTitleEmphasis',
    title: 'Hero: Title (emphasised line)',
    description: 'The second, bold italic line of the home page title.',
  },
  {
    key: 'homeHeroSubtitle',
    title: 'Hero: Subtitle',
    description: 'The paragraph under the home page title.',
    multiline: true,
  },
  {
    key: 'homeAboutUrl',
    title: 'Link: About the Project',
    description:
      'Target of the "About the Project" button and the footer project link; carousel slides linking to /about go here too.',
  },
  {
    key: 'homeCardManuscriptsTitle',
    title: 'Manuscripts Card: Title',
    description: 'Title of the "Discover the Collection" card linking to manuscript search.',
  },
  {
    key: 'homeCardManuscriptsDesc',
    title: 'Manuscripts Card: Description',
    description: 'Text of the manuscripts card.',
    multiline: true,
  },
  {
    key: 'homeCardHandsTitle',
    title: 'Hands Card: Title',
    description: 'Title of the "Discover the Collection" card linking to hand search.',
  },
  {
    key: 'homeCardHandsDesc',
    title: 'Hands Card: Description',
    description: 'Text of the hands card.',
    multiline: true,
  },
  {
    key: 'homeCardContextTitle',
    title: 'Context Card: Title',
    description:
      'Title of the third "Discover the Collection" card, which links to the context page.',
  },
  {
    key: 'homeCardContextDesc',
    title: 'Context Card: Description',
    description: 'Text of the context card.',
    multiline: true,
  },
  {
    key: 'homeContextUrl',
    title: 'Link: Context Page',
    description: 'Target of the context card and of the link under the quote.',
  },
  {
    key: 'homeQuote',
    title: 'Quote',
    description: 'The large quotation in the "About the Project" block. Include quotation marks.',
    multiline: true,
  },
  {
    key: 'homeQuoteLinkLabel',
    title: 'Quote: Link Label',
    description: 'Text of the link under the quote (it points to the context page link above).',
  },
];

async function fetchModelLabels(): Promise<ModelLabelsConfig> {
  const config = parseModelLabels(await backofficeGet<unknown>(SITE_LABELS_PATH));
  if (!config) throw new Error('No stored labels to edit');
  return config;
}

/** Django stores only the keys sent and answers with every stored label; null if none came back. */
async function saveModelLabels(
  labels: Partial<Record<ModelLabelKey, LocalizedLabel>>
): Promise<ModelLabelsConfig | null> {
  return parseModelLabels(await backofficePut<unknown>(SITE_LABELS_PATH, { labels }));
}

const LOCALE_FIELD_META: Array<{ locale: ModelLabelLocale; title: string }> = [
  { locale: 'en', title: 'English' },
  { locale: 'fr', title: 'French' },
  { locale: 'de', title: 'German' },
];

function LabelFieldsGrid({
  fields,
  config,
  defaults,
  onChange,
}: {
  fields: LabelFieldMeta[];
  config: ModelLabelsConfig;
  defaults: ModelLabelsConfig;
  onChange: (key: ModelLabelKey, locale: ModelLabelLocale, value: string) => void;
}) {
  // A blank hideable label stays blank, so don't suggest the default will show.
  const placeholder = (key: ModelLabelKey, locale: ModelLabelLocale) =>
    isHideableLabel(key) ? undefined : defaults.labels[key][locale];

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {fields.map((field) => (
        <div key={field.key} className="space-y-3 rounded-md border p-4">
          <Label className="font-medium">{field.title}</Label>
          <div className="grid gap-2 sm:grid-cols-3">
            {LOCALE_FIELD_META.map(({ locale, title }) => (
              <div key={locale} className="space-y-1">
                <Label
                  htmlFor={`model-label-${field.key}-${locale}`}
                  className="text-xs font-normal text-muted-foreground"
                >
                  {title}
                </Label>
                {field.multiline ? (
                  <textarea
                    id={`model-label-${field.key}-${locale}`}
                    value={config.labels[field.key]?.[locale] ?? ''}
                    onChange={(event) => onChange(field.key, locale, event.target.value)}
                    placeholder={placeholder(field.key, locale)}
                    rows={4}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  />
                ) : (
                  <Input
                    id={`model-label-${field.key}-${locale}`}
                    value={config.labels[field.key]?.[locale] ?? ''}
                    onChange={(event) => onChange(field.key, locale, event.target.value)}
                    placeholder={placeholder(field.key, locale)}
                  />
                )}
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">{field.description}</p>
        </div>
      ))}
    </div>
  );
}

export default function TranslationsPage() {
  const t = useTranslations('backoffice');
  const { isAuthenticated } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const defaults = getDefaultModelLabelsConfig();

  const {
    data: serverConfig,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['model-labels'],
    queryFn: fetchModelLabels,
  });

  const [config, setConfig] = useState<ModelLabelsConfig>(defaults);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!serverConfig) return;
    setConfig(serverConfig); // oxlint-disable-line react-hooks/set-state-in-effect
    setDirty(false);
  }, [serverConfig]);

  useUnsavedGuard(dirty);

  const saveMut = useMutation({
    mutationFn: () => {
      const changed = (Object.keys(config.labels) as ModelLabelKey[]).filter(
        (key) =>
          config.labels[key].en !== serverConfig!.labels[key].en ||
          config.labels[key].fr !== serverConfig!.labels[key].fr ||
          config.labels[key].de !== serverConfig!.labels[key].de
      );
      return saveModelLabels(Object.fromEntries(changed.map((key) => [key, config.labels[key]])));
    },
    onSuccess: (saved) => {
      toast.success(t('translations.toastSaved'));
      if (saved) queryClient.setQueryData(['model-labels'], saved);
      else queryClient.invalidateQueries({ queryKey: ['model-labels'] });
      setDirty(false);
      router.refresh();
    },
    onError: (err: Error) => {
      toast.error(t('translations.toastFailedSave'), { description: formatApiError(err) });
    },
  });

  const handleSave = useCallback(() => {
    if (!dirty || !isAuthenticated || saveMut.isPending) return;
    saveMut.mutate();
  }, [dirty, isAuthenticated, saveMut]);

  useKeyboardShortcut('mod+s', handleSave);

  const handleDiscard = useCallback(() => {
    if (serverConfig) {
      setConfig(serverConfig);
      setDirty(false);
    }
  }, [serverConfig]);

  const handleLabelChange = (key: ModelLabelKey, locale: ModelLabelLocale, value: string) => {
    setConfig((prev) => ({
      labels: {
        ...prev.labels,
        [key]: { ...prev.labels[key], [locale]: value },
      },
    }));
    setDirty(true);
  };

  if (isLoading) {
    return <BackofficeLoadingState />;
  }

  if (isError) {
    return (
      <BackofficeErrorState message={t('translations.failedLoad')} onRetry={() => refetch()} />
    );
  }

  return (
    <div className="space-y-5 pb-16">
      <div className="flex items-center gap-3">
        <Languages className="h-6 w-6 text-primary" />
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t('translations.title')}</h1>
          <p className="text-sm text-muted-foreground">{t('translations.subtitle')}</p>
        </div>
      </div>

      <div className="rounded-lg border bg-card p-6 space-y-6">
        <div>
          <h2 className="text-base font-medium">{t('translations.sectionGeneralTitle')}</h2>
          <p className="text-sm text-muted-foreground mt-1">
            {t('translations.sectionGeneralDesc')}
          </p>
        </div>

        <LabelFieldsGrid
          fields={generalConfigFieldMeta}
          config={config}
          defaults={defaults}
          onChange={handleLabelChange}
        />
      </div>

      <div className="rounded-lg border bg-card p-6 space-y-6">
        <div>
          <h2 className="text-base font-medium">{t('translations.sectionHomeTitle')}</h2>
          <p className="text-sm text-muted-foreground mt-1">{t('translations.sectionHomeDesc')}</p>
        </div>

        <LabelFieldsGrid
          fields={homePageFieldMeta}
          config={config}
          defaults={defaults}
          onChange={handleLabelChange}
        />
      </div>

      <div className="rounded-lg border bg-card p-6 space-y-6">
        <div>
          <h2 className="text-base font-medium">{t('translations.sectionLabelsTitle')}</h2>
          <p className="text-sm text-muted-foreground mt-1">
            {t('translations.sectionLabelsDesc')}
          </p>
        </div>

        <LabelFieldsGrid
          fields={fieldMeta}
          config={config}
          defaults={defaults}
          onChange={handleLabelChange}
        />
      </div>

      <div className="rounded-lg border bg-card p-6 space-y-6">
        <div>
          <h2 className="text-base font-medium">{t('translations.sectionSearchTitle')}</h2>
          <p className="text-sm text-muted-foreground mt-1">
            {t('translations.sectionSearchDesc')}
          </p>
        </div>

        <LabelFieldsGrid
          fields={searchCategoryFieldMeta}
          config={config}
          defaults={defaults}
          onChange={handleLabelChange}
        />
      </div>

      <UnsavedChangesBar
        visible={dirty}
        onSave={handleSave}
        onDiscard={handleDiscard}
        saving={saveMut.isPending}
      />
    </div>
  );
}
