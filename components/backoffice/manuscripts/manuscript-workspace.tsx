'use client';

import { useEffect, useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/contexts/auth-context';
import { useRouter, useSearchParams } from 'next/navigation';
import { toast } from 'sonner';
import { Save, Trash2, Loader2, ArrowLeft, ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ConfirmDialog } from '@/components/backoffice/common/confirm-dialog';
import { DateCombobox } from '@/components/backoffice/common/date-combobox';
import { FieldLabel } from '@/components/backoffice/common/help-tooltip';
import { DateListField } from '@/components/backoffice/common/date-list-field';
import { CompletenessChecklist } from '@/components/backoffice/common/completeness-checklist';
import { UnsavedChangesBar } from '@/components/backoffice/common/unsaved-changes-bar';
import { BackofficeErrorState } from '@/components/backoffice/common/query-state';
import { CatalogueNumbersSection } from './catalogue-numbers-section';
import { OriginsSection } from './origins-section';
import { DescriptionsSection } from './descriptions-section';
import { MsDescSection } from './msdesc-section';
import { CurrentLocationSection } from './current-location-section';
import { ItemPartsTab } from './item-parts-tab';
import {
  getHistoricalItem,
  updateHistoricalItem,
  deleteHistoricalItem,
} from '@/services/backoffice/manuscripts';
import { backofficeKeys } from '@/lib/backoffice/query-keys';
import { hasPublicPage } from '@/lib/backoffice-urls';
import { toastApiError } from '@/lib/backoffice/format-api-error';
import { showsOldProbableDate } from '@/lib/probable-dates';
import { useUnsavedGuard } from '@/hooks/backoffice/use-unsaved-guard';
import { useKeyboardShortcut } from '@/hooks/backoffice/use-keyboard-shortcut';
import { useRecentEntities } from '@/hooks/backoffice/use-recent-entities';
import type { HistoricalItemDetail } from '@/types/backoffice';
import { useModelLabels } from '@/contexts/model-labels-context';
import { useDates, useFormats, useItemTypes } from '@/hooks/backoffice/use-lookups';

interface ManuscriptWorkspaceProps {
  itemId: number;
}

// Mirrors HISTORICAL_ITEM_HAIR_TYPES on the backend: stored values are
// lowercase choice keys, labels are the canonical display form.
const HAIR_TYPES = [
  { value: 'fhfh', label: 'FHFH' },
  { value: 'fhhf', label: 'FHHF' },
  { value: 'hffh', label: 'HFFH' },
  { value: 'hfhf', label: 'HFHF' },
  { value: 'mixed', label: 'Mixed' },
];

export function ManuscriptWorkspace({ itemId }: ManuscriptWorkspaceProps) {
  const t = useTranslations('backoffice');
  const { isAuthenticated } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { getLabel, getPluralLabel } = useModelLabels();

  const historicalItemLabel = getLabel('historicalItem');
  const catalogueLabelPlural = getPluralLabel('catalogueNumber');
  const dateLabel = getLabel('date');
  const hairTypeLabel = getLabel('fieldHairType');

  const {
    data: item,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: backofficeKeys.manuscripts.detail(itemId),
    queryFn: () => getHistoricalItem(itemId),
    enabled: isAuthenticated,
  });

  const { data: formats } = useFormats();

  const { data: itemTypes } = useItemTypes();

  const { data: dates, isError: datesFailed } = useDates();

  const { track } = useRecentEntities();

  const [draft, setDraft] = useState<Partial<HistoricalItemDetail>>({});
  const [dirty, setDirty] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [activeTab, setActiveTab] = useState(
    searchParams.get('tab') === 'parts' ? 'parts' : 'details'
  );
  const [openPartId, setOpenPartId] = useState<number | undefined>(
    Number(searchParams.get('part'))
  );
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;

  useEffect(() => {
    if (item) {
      const label =
        item.catalogue_numbers.length > 0
          ? item.catalogue_numbers.map((cn) => `${cn.catalogue_label} ${cn.number}`).join(', ')
          : `${historicalItemLabel} #${item.id}`;
      track({ label, href: `/backoffice/manuscripts/${itemId}`, type: historicalItemLabel });
      // A refetch (e.g. after editing the item from this page) must not wipe unsaved edits.
      if (dirtyRef.current) return;
      // Sync draft from item; intentional setState in effect.
      // oxlint-disable-next-line react-hooks/set-state-in-effect
      setDraft({
        type: item.type,
        format: item.format,
        language: item.language,
        hair_type: item.hair_type,
        date: item.date,
        probable_dates: item.probable_dates ?? [],
        probable_text_date: item.probable_text_date,
        dating_notes: item.dating_notes,
      });
    }
  }, [item, itemId, track, historicalItemLabel]);

  const updateField = <K extends keyof typeof draft>(field: K, value: (typeof draft)[K]) => {
    setDraft((prev) => ({ ...prev, [field]: value }));
    setDirty(true);
  };

  // Warn before leaving with unsaved changes
  useUnsavedGuard(dirty);

  const saveMut = useMutation({
    mutationFn: () => updateHistoricalItem(itemId, draft),
    onSuccess: () => {
      toast.success(t('manuscriptWorkspace.toastSaved', { label: historicalItemLabel }));
      queryClient.invalidateQueries({
        queryKey: backofficeKeys.manuscripts.detail(itemId),
      });
      queryClient.invalidateQueries({
        queryKey: backofficeKeys.manuscripts.all(),
      });
      setDirty(false);
    },
    onError: (err) => {
      toastApiError(
        t('manuscriptWorkspace.toastFailedSave', { label: historicalItemLabel.toLowerCase() }),
        err
      );
    },
  });

  // Cmd+S to save
  useKeyboardShortcut(
    'mod+s',
    () => {
      if (dirty && !saveMut.isPending) saveMut.mutate();
    },
    dirty
  );

  const deleteMut = useMutation({
    mutationFn: () => deleteHistoricalItem(itemId),
    onSuccess: () => {
      toast.success(t('manuscriptWorkspace.toastDeleted', { label: historicalItemLabel }));
      queryClient.invalidateQueries({
        queryKey: backofficeKeys.manuscripts.all(),
      });
      router.push('/backoffice/manuscripts');
    },
    onError: (err) => {
      toastApiError(
        t('manuscriptWorkspace.toastFailedDelete', { label: historicalItemLabel.toLowerCase() }),
        err
      );
    },
  });

  if (isError && !item) {
    return (
      <BackofficeErrorState
        message={t('manuscriptWorkspace.failedLoad', { label: historicalItemLabel.toLowerCase() })}
        onRetry={() => refetch()}
      />
    );
  }
  if (isLoading || !item) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const dateLabels = new Map((dates ?? []).map((d) => [d.id, d.date]));
  const datesPending = !dates && !datesFailed && (item.probable_dates ?? []).length > 0;
  const showOldProbableDate =
    !datesPending &&
    showsOldProbableDate(
      item.probable_text_date,
      (item.probable_dates ?? []).map((dateId) => dateLabels.get(dateId) ?? '')
    );

  const heading = (() => {
    if (item.catalogue_numbers.length > 0) {
      return item.catalogue_numbers.map((cn) => `${cn.catalogue_label} ${cn.number}`).join(', ');
    }
    const firstPart = item.item_parts[0];
    if (firstPart?.display_label) {
      return firstPart.display_label;
    }
    return `${historicalItemLabel} #${item.id}`;
  })();

  const publicPartId =
    item.item_parts.length === 1 && hasPublicPage(item.item_parts[0])
      ? item.item_parts[0].id
      : undefined;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Link
              href="/backoffice/manuscripts"
              className="text-muted-foreground hover:text-foreground transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <h1 className="text-xl font-semibold">{heading}</h1>
            {/* Public site keys manuscripts by ItemPart id, not HistoricalItem id. */}
            {publicPartId !== undefined && (
              <Link
                href={`/manuscripts/${publicPartId}`}
                target="_blank"
                rel="noopener noreferrer"
                title={t('manuscriptWorkspace.viewPublicPage')}
                aria-label={t('manuscriptWorkspace.viewPublicPage')}
                className="text-muted-foreground hover:text-foreground transition-colors"
              >
                <ExternalLink className="h-4 w-4" />
              </Link>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="secondary">
              {itemTypes?.find((type) => type.value === item.type)?.label ?? item.type}
            </Badge>
            {item.date_display && (
              <span className="text-sm text-muted-foreground">{item.date_display}</span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="text-destructive"
            onClick={() => setDeleteOpen(true)}
          >
            <Trash2 className="h-3.5 w-3.5 mr-1" />
            {t('manuscriptWorkspace.deleteButton')}
          </Button>
          <Button size="sm" onClick={() => saveMut.mutate()} disabled={!dirty || saveMut.isPending}>
            {saveMut.isPending ? (
              <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" />
            ) : (
              <Save className="h-3.5 w-3.5 mr-1" />
            )}
            {t('manuscriptWorkspace.saveButton')}
          </Button>
        </div>
      </div>

      {/* Relationship summary bar */}
      {(() => {
        const partsCount = item.item_parts.length;
        const imagesCount = item.item_parts.reduce((sum, p) => sum + (p.images?.length ?? 0), 0);
        const catalogueCount = item.catalogue_numbers.length;
        const descriptionsCount = item.descriptions.length;
        const badges = [
          [t('manuscriptWorkspace.badgeParts'), partsCount],
          [t('manuscriptWorkspace.badgeImages'), imagesCount],
          [catalogueLabelPlural, catalogueCount],
          [t('manuscriptWorkspace.badgeDescriptions'), descriptionsCount],
        ] as const;
        return (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            {badges.map(([label, count]) => (
              <Badge key={label} variant="secondary" className="font-normal text-muted-foreground">
                {label} ({count})
              </Badge>
            ))}
          </div>
        );
      })()}

      {/* Completeness checklist */}
      <CompletenessChecklist
        items={[
          {
            label: t('manuscriptWorkspace.checklistCurrentItem'),
            complete: item.item_parts.length > 0 && item.item_parts[0].current_item != null,
            value: item.item_parts[0]?.current_item_display ?? undefined,
          },
          {
            label: dateLabel,
            complete: item.date != null,
            value: item.date_display ?? undefined,
          },
          {
            label: t('manuscriptWorkspace.checklistFormat'),
            complete: item.format != null,
            value: item.format_display ?? undefined,
          },
          {
            label: t('manuscriptWorkspace.checklistLanguage'),
            complete: !!item.language,
          },
          {
            label: catalogueLabelPlural,
            complete: item.catalogue_numbers.length > 0,
            value:
              item.catalogue_numbers.length > 0
                ? t('manuscriptWorkspace.entryCount', { count: item.catalogue_numbers.length })
                : undefined,
          },
          {
            label: t('manuscriptWorkspace.checklistDescriptions'),
            complete: item.descriptions.length > 0,
            value:
              item.descriptions.length > 0
                ? t('manuscriptWorkspace.entryCount', { count: item.descriptions.length })
                : undefined,
          },
          {
            label: t('manuscriptWorkspace.checklistParts'),
            complete: item.item_parts.length > 0,
            value:
              item.item_parts.length > 0
                ? t('manuscriptWorkspace.partCount', { count: item.item_parts.length })
                : undefined,
          },
        ]}
      />

      {/* Tabs */}
      <Tabs
        value={activeTab}
        onValueChange={(tab) => {
          setActiveTab(tab);
          // Only the first opening of the tab lands on the linked part.
          setOpenPartId(undefined);
        }}
      >
        <TabsList>
          <TabsTrigger value="details">{t('manuscriptWorkspace.tabDetails')}</TabsTrigger>
          <TabsTrigger value="parts">
            {t('manuscriptWorkspace.tabPartsLabel')} ({item.item_parts.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="details" className="space-y-6 mt-4">
          {/* Basic fields */}
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <FieldLabel helpField="manuscript.type">
                {t('manuscriptWorkspace.fieldType')}
              </FieldLabel>
              <Select value={draft.type ?? ''} onValueChange={(val) => updateField('type', val)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {itemTypes?.map((it) => (
                    <SelectItem key={it.value} value={it.value}>
                      {it.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <FieldLabel helpField="manuscript.format">
                {t('manuscriptWorkspace.fieldFormat')}
              </FieldLabel>
              <Select
                value={String(draft.format ?? '__none')}
                onValueChange={(val) =>
                  updateField('format', val === '__none' ? null : Number(val))
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none">{t('manuscriptWorkspace.selectNone')}</SelectItem>
                  {(formats ?? []).map((f) => (
                    <SelectItem key={f.id} value={String(f.id)}>
                      {f.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <FieldLabel helpField="manuscript.date" htmlFor="item-date">
                {t('manuscriptWorkspace.fieldAttributedDate')}
              </FieldLabel>
              <DateCombobox
                id="item-date"
                value={draft.date ?? null}
                selectedLabel={draft.date === item.date ? item.date_display : undefined}
                onChange={(next) => {
                  updateField('date', next);
                  updateField(
                    'probable_dates',
                    (draft.probable_dates ?? []).filter((dateId) => dateId !== next)
                  );
                }}
              />
            </div>

            <div className="space-y-1.5">
              <FieldLabel helpField="manuscript.probableDates" htmlFor="manuscript-probable-dates">
                {t('manuscriptWorkspace.fieldProbableDates')}
              </FieldLabel>
              <DateListField
                id="manuscript-probable-dates"
                value={draft.probable_dates ?? []}
                dates={dates}
                attributed={draft.date}
                onChange={(value) => updateField('probable_dates', value)}
              />
            </div>

            {showOldProbableDate && (
              <div className="space-y-1.5">
                <FieldLabel
                  helpField="manuscript.probableTextDate"
                  htmlFor="manuscript-old-probable-date"
                >
                  {t('manuscriptWorkspace.fieldOldProbableDate')}
                </FieldLabel>
                <Input
                  id="manuscript-old-probable-date"
                  value={draft.probable_text_date ?? ''}
                  onChange={(e) => updateField('probable_text_date', e.target.value)}
                />
              </div>
            )}

            <div className="space-y-1.5">
              <FieldLabel helpField="manuscript.language">
                {t('manuscriptWorkspace.fieldLanguage')}
              </FieldLabel>
              <Input
                value={draft.language ?? ''}
                onChange={(e) => updateField('language', e.target.value)}
                placeholder={t('manuscriptWorkspace.languagePlaceholder')}
              />
            </div>

            <div className="space-y-1.5">
              <FieldLabel helpField="manuscript.hair_type">{hairTypeLabel}</FieldLabel>
              <Select
                value={draft.hair_type ?? '__none'}
                onValueChange={(val) => updateField('hair_type', val === '__none' ? null : val)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none">{t('manuscriptWorkspace.selectNone')}</SelectItem>
                  {HAIR_TYPES.map((h) => (
                    <SelectItem key={h.value} value={h.value}>
                      {h.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5 lg:col-span-3">
              <FieldLabel helpField="manuscript.datingNotes">
                {t('manuscriptWorkspace.fieldDatingNotes')}
              </FieldLabel>
              <textarea
                value={draft.dating_notes ?? ''}
                onChange={(e) => updateField('dating_notes', e.target.value)}
                placeholder={t('manuscriptWorkspace.datingNotesPlaceholder')}
                className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
              />
            </div>
          </div>

          {/* Current Location */}
          <CurrentLocationSection
            historicalItemId={itemId}
            itemParts={item.item_parts}
            onNavigateToParts={() => setActiveTab('parts')}
          />

          {/* Catalogue Numbers */}
          <CatalogueNumbersSection
            historicalItemId={itemId}
            catalogueNumbers={item.catalogue_numbers}
          />

          <OriginsSection historicalItemId={itemId} origins={item.origins} />

          {/* Structured TEI description (msDesc) */}
          <MsDescSection historicalItemId={itemId} itemParts={item.item_parts} />

          {/* Descriptions */}
          <DescriptionsSection historicalItemId={itemId} descriptions={item.descriptions} />
        </TabsContent>

        <TabsContent value="parts" className="mt-4">
          <ItemPartsTab
            historicalItemId={itemId}
            itemParts={item.item_parts}
            openPartId={openPartId}
          />
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={`Delete this ${historicalItemLabel.toLowerCase()}?`}
        description={`This will permanently delete this ${historicalItemLabel.toLowerCase()} and all related parts, images, and texts.`}
        confirmLabel="Delete"
        loading={deleteMut.isPending}
        onConfirm={() => deleteMut.mutate()}
      />

      <UnsavedChangesBar
        visible={dirty}
        onSave={() => saveMut.mutate()}
        onDiscard={() => {
          if (item) {
            setDraft({
              type: item.type,
              format: item.format,
              language: item.language,
              hair_type: item.hair_type,
              date: item.date,
              probable_dates: item.probable_dates ?? [],
              probable_text_date: item.probable_text_date,
              dating_notes: item.dating_notes,
            });
            setDirty(false);
          }
        }}
        saving={saveMut.isPending}
      />
    </div>
  );
}
