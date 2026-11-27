'use client';

import { use, useState, useMemo } from 'react';
import { useTranslations } from 'next-intl';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/auth-context';
import Link from 'next/link';
import { ArrowLeft, Loader2, Image as ImageIcon, Check, ExternalLink } from 'lucide-react';
import { IiifThumbnail } from '@/components/backoffice/common/iiif-thumbnail';
import { PlaceCombobox } from '@/components/backoffice/common/place-combobox';
import { DateListField } from '@/components/backoffice/common/date-list-field';
import { HandDescriptionsSection } from '@/components/backoffice/scribes/hand-descriptions-section';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ConfirmDialog } from '@/components/backoffice/common/confirm-dialog';
import { EntityEditorActions } from '@/components/backoffice/common/entity-editor-actions';
import {
  BackofficeErrorState,
  BackofficeLoadingState,
  BackofficeInlineError,
} from '@/components/backoffice/common/query-state';
import { getHand, updateHand, deleteHand } from '@/services/backoffice/scribes';
import { backofficeKeys } from '@/lib/backoffice/query-keys';
import { useEntityEditor } from '@/hooks/backoffice/use-entity-editor';
import { walkPaginated } from '@/lib/backoffice/walk-paginated';
import type { AdminItemImage } from '@/services/backoffice/manuscripts';
import { useDates, useScripts } from '@/hooks/backoffice/use-lookups';

export default function HandDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const t = useTranslations('backoffice');
  const { id: rawId } = use(params);
  const id = Number(rawId);
  const { isAuthenticated } = useAuth();
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [descriptionsDirty, setDescriptionsDirty] = useState(false);

  const editor = useEntityEditor({
    id,
    queryKey: backofficeKeys.hands.detail(id),
    invalidateKeys: [backofficeKeys.hands.detail(id), backofficeKeys.hands.all()],
    fetchFn: getHand,
    toForm: (h) => ({
      name: h.name,
      place: h.place,
      date: h.date,
      probable_dates: h.probable_dates ?? [],
      dating_notes: h.dating_notes ?? '',
      internal_note: h.internal_note ?? '',
      script: h.script,
      display_order: h.display_order,
      item_part_images: h.item_part_images ?? [],
    }),
    saveFn: (hid, form) => updateHand(hid, form),
    deleteFn: deleteHand,
    listRoute: '/backoffice/hands',
    label: 'Hand',
    externalDirty: descriptionsDirty,
  });

  // Fetch images for the hand's item part. Walk all pages — `limit: 200` was
  // silently capped at DRF's max_limit=100, so editors associating a hand with
  // images on a multi-folio cartulary couldn't reach folios past the 100th.
  const itemPart = editor.entity?.item_part;
  const {
    data: imagesData,
    isLoading: imagesLoading,
    isError: imagesFailed,
    isFetching: imagesFetching,
    refetch: refetchImages,
  } = useQuery({
    queryKey: backofficeKeys.itemImages.forPart(itemPart),
    queryFn: () =>
      walkPaginated<AdminItemImage>(
        `/api/v1/manuscripts/management/item-images/?item_part=${itemPart}&limit=100`
      ),
    enabled: isAuthenticated && !!itemPart,
  });

  const availableImages = useMemo(() => imagesData ?? [], [imagesData]);

  const { data: dates } = useDates();
  const {
    data: scripts,
    isError: scriptsFailed,
    isFetching: scriptsFetching,
    refetch: refetchScripts,
  } = useScripts();

  if (editor.isError) {
    return (
      <BackofficeErrorState
        message={t('handsDetail.failedLoad')}
        onRetry={() => editor.refetch()}
      />
    );
  }
  if (editor.isLoading || !editor.entity || !editor.form) {
    return <BackofficeLoadingState />;
  }

  const hand = editor.entity;
  const { form, setForm } = editor;

  const toggleImage = (imageId: number) => {
    setForm({
      item_part_images: form.item_part_images.includes(imageId)
        ? form.item_part_images.filter((i) => i !== imageId)
        : [...form.item_part_images, imageId],
    });
  };
  const selectAllImages = () => setForm({ item_part_images: availableImages.map((img) => img.id) });
  const deselectAllImages = () => setForm({ item_part_images: [] });

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-2">
          <Link href="/backoffice/hands" className="text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <h1 className="text-xl font-semibold">{hand.name}</h1>
          {hand.script_name && <Badge variant="outline">{hand.script_name}</Badge>}
        </div>
        <div className="flex items-center gap-2">
          <EntityEditorActions
            dirty={editor.dirty}
            isSaving={editor.isSaving}
            onSave={editor.save}
            onDelete={() => setDeleteOpen(true)}
          />
        </div>
      </div>

      {/* Read-only info card */}
      <div className="rounded-md border p-4 text-sm space-y-1">
        <p>
          <span className="text-muted-foreground">{t('handsDetail.labelScribe')}</span>{' '}
          <Link
            href={`/backoffice/scribes/${hand.scribe}`}
            className="text-primary hover:underline"
          >
            {hand.scribe_name}
          </Link>
        </p>
        <p>
          <span className="text-muted-foreground">{t('handsDetail.labelItemPart')}</span>{' '}
          <Link
            href={`/backoffice/manuscripts/${hand.item_part}`}
            className="text-primary hover:underline"
          >
            {hand.item_part_display}
          </Link>
        </p>
      </div>

      {/* Quick links */}
      <div className="flex items-center gap-2">
        <Link href={`/hands/${id}`} target="_blank">
          <Button variant="outline" size="sm" className="h-7 text-xs gap-1">
            <ExternalLink className="h-3 w-3" />
            {t('handsDetail.viewPublicPage')}
          </Button>
        </Link>
        <Link href={`/backoffice/scribes/${hand.scribe}`}>
          <Button variant="outline" size="sm" className="h-7 text-xs gap-1">
            {t('handsDetail.goToScribe')}
          </Button>
        </Link>
      </div>

      {/* Editable fields */}
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="hand-name">{t('handsDetail.labelName')}</Label>
          <Input
            id="hand-name"
            value={form.name}
            onChange={(e) => setForm({ name: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="hand-place">{t('handsDetail.labelPlace')}</Label>
          <PlaceCombobox
            id="hand-place"
            value={form.place}
            selectedLabel={form.place === hand.place ? hand.place_display : undefined}
            onChange={(placeId) => setForm({ place: placeId })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="hand-date">{t('handsDetail.labelDate')}</Label>
          <Select
            value={String(form.date ?? '__none')}
            onValueChange={(val) => {
              const next = val === '__none' ? null : Number(val);
              setForm({
                date: next,
                probable_dates: form.probable_dates.filter((dateId) => dateId !== next),
              });
            }}
          >
            <SelectTrigger id="hand-date">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none">{t('handsDetail.selectNoDate')}</SelectItem>
              {(dates ?? []).map((d) => (
                <SelectItem key={d.id} value={String(d.id)}>
                  {d.date}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="hand-probable-dates">{t('handsDetail.labelProbableDates')}</Label>
          <DateListField
            id="hand-probable-dates"
            value={form.probable_dates}
            dates={dates}
            attributed={form.date}
            onChange={(value) => setForm({ probable_dates: value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="hand-script">{t('handsDetail.labelScript')}</Label>
          <Select
            value={String(form.script ?? '__none')}
            onValueChange={(val) => setForm({ script: val === '__none' ? null : Number(val) })}
          >
            <SelectTrigger id="hand-script">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none">{t('handsDetail.selectNoScript')}</SelectItem>
              {hand.script !== null &&
                hand.script_name &&
                !scripts?.some((s) => s.id === hand.script) && (
                  <SelectItem value={String(hand.script)}>{hand.script_name}</SelectItem>
                )}
              {(scripts ?? []).map((s) => (
                <SelectItem key={s.id} value={String(s.id)}>
                  {s.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {scriptsFailed && (
            <BackofficeInlineError
              message={t('handsDetail.scriptsLoadFailed')}
              retrying={scriptsFetching}
              onRetry={() => refetchScripts()}
            />
          )}
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="hand-display-order">{t('handsDetail.labelDisplayOrder')}</Label>
          <Input
            id="hand-display-order"
            type="number"
            min={0}
            step={1}
            value={form.display_order}
            aria-describedby="hand-display-order-hint"
            onChange={(e) =>
              setForm({ display_order: Math.max(0, Math.trunc(Number(e.target.value) || 0)) })
            }
          />
          <p id="hand-display-order-hint" className="text-xs text-muted-foreground">
            {t('handsDetail.displayOrderHint')}
          </p>
        </div>
        <div className="col-span-2 space-y-1.5">
          <Label htmlFor="hand-dating-notes">{t('handsDetail.labelDatingNotes')}</Label>
          <textarea
            id="hand-dating-notes"
            value={form.dating_notes}
            onChange={(e) => setForm({ dating_notes: e.target.value })}
            className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
          />
        </div>
        <div className="col-span-2 space-y-1.5">
          <Label htmlFor="hand-internal-note">{t('handsDetail.labelInternalNote')}</Label>
          <textarea
            id="hand-internal-note"
            value={form.internal_note}
            aria-describedby="hand-internal-note-hint"
            onChange={(e) => setForm({ internal_note: e.target.value })}
            className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
          />
          <p id="hand-internal-note-hint" className="text-xs text-muted-foreground">
            {t('handsDetail.internalNoteHint')}
          </p>
        </div>
      </div>

      <HandDescriptionsSection
        handId={id}
        descriptions={hand.descriptions ?? []}
        onDirtyChange={setDescriptionsDirty}
      />

      {/* Image selection section */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ImageIcon className="h-4 w-4 text-muted-foreground" />
            <Label className="text-base">{t('handsDetail.imagesLabel')}</Label>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">
              {t('handsDetail.imagesCount', {
                selected: form.item_part_images.length,
                total: availableImages.length,
              })}
            </span>
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              onClick={selectAllImages}
              disabled={
                !imagesData ||
                imagesFailed ||
                form.item_part_images.length === availableImages.length
              }
            >
              {t('handsDetail.selectAll')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs"
              onClick={deselectAllImages}
              disabled={form.item_part_images.length === 0}
            >
              {t('handsDetail.deselectAll')}
            </Button>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">{t('handsDetail.imagesHelp')}</p>

        {imagesLoading ? (
          <div className="flex items-center justify-center h-24 rounded-md border border-dashed">
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
          </div>
        ) : imagesFailed ? (
          <BackofficeInlineError
            message={t('handsDetail.imagesLoadFailed')}
            retrying={imagesFetching}
            onRetry={() => refetchImages()}
          />
        ) : availableImages.length === 0 ? (
          <div className="rounded-md border border-dashed p-6 text-center text-muted-foreground text-sm">
            {t('handsDetail.noImages')}
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
            {availableImages.map((img) => {
              const isSelected = form.item_part_images.includes(img.id);
              return (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => toggleImage(img.id)}
                  className={`
                    relative group rounded-lg border-2 p-3 text-left transition-all
                    ${
                      isSelected
                        ? 'border-primary bg-primary/5'
                        : 'border-muted hover:border-muted-foreground/30'
                    }
                  `}
                >
                  {/* Check indicator */}
                  <div
                    className={`
                      absolute top-2 right-2 h-5 w-5 rounded-full flex items-center justify-center transition-colors
                      ${
                        isSelected
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-muted text-transparent group-hover:bg-muted-foreground/20'
                      }
                    `}
                  >
                    <Check className="h-3 w-3" />
                  </div>

                  <IiifThumbnail image={img.image} locus={img.locus} className="mb-2" />

                  <div className="space-y-0.5">
                    <p className="text-xs font-medium truncate">
                      {img.locus || `Image #${img.id}`}
                    </p>
                    <p className="text-[10px] text-muted-foreground">ID: {img.id}</p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={t('handsDetail.deleteTitle', { name: hand.name })}
        description={t('handsDetail.deleteDescription')}
        confirmLabel={t('handsDetail.deleteConfirm')}
        loading={editor.isDeleting}
        onConfirm={editor.remove}
      />
    </div>
  );
}
