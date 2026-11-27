'use client';

import { use, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/auth-context';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { ArrowLeft, PenTool, ExternalLink, Calendar, MapPin } from 'lucide-react';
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
import { getScribe, updateScribe, deleteScribe } from '@/services/backoffice/scribes';
import { backofficeKeys } from '@/lib/backoffice/query-keys';
import { useEntityEditor } from '@/hooks/backoffice/use-entity-editor';
import { walkPaginated } from '@/lib/backoffice/walk-paginated';
import type { AdminHandListItem } from '@/types/backoffice';
import { useDates } from '@/hooks/backoffice/use-lookups';
import { PlaceCombobox } from '@/components/backoffice/common/place-combobox';
import { DateListField } from '@/components/backoffice/common/date-list-field';

export default function ScribeDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const t = useTranslations('backoffice');
  const { id: rawId } = use(params);
  const id = Number(rawId);
  const { isAuthenticated } = useAuth();
  const [deleteOpen, setDeleteOpen] = useState(false);

  const editor = useEntityEditor({
    id,
    queryKey: backofficeKeys.scribes.detail(id),
    invalidateKeys: [backofficeKeys.scribes.detail(id), backofficeKeys.scribes.all()],
    fetchFn: getScribe,
    toForm: (s) => ({
      name: s.name,
      scriptorium: s.scriptorium,
      period: s.period,
      probable_dates: s.probable_dates ?? [],
      dating_notes: s.dating_notes ?? '',
    }),
    saveFn: (sid, form) => updateScribe(sid, form),
    deleteFn: deleteScribe,
    listRoute: '/backoffice/scribes',
    label: 'Scribe',
  });

  // Walk all pages, not just the first DRF page (default 20): a productive
  // scribe can have many hands across many manuscripts.
  const {
    data: hands,
    isError: handsFailed,
    isFetching: handsFetching,
    refetch: refetchHands,
  } = useQuery({
    queryKey: backofficeKeys.hands.list({ scribe: id }),
    queryFn: () =>
      walkPaginated<AdminHandListItem>(`/api/v1/management/scribes/hands/?scribe=${id}&limit=100`),
    enabled: isAuthenticated,
  });

  const { data: dates } = useDates();

  if (editor.isError) {
    return (
      <BackofficeErrorState
        message={t('scribesDetail.failedLoad')}
        onRetry={() => editor.refetch()}
      />
    );
  }
  if (editor.isLoading || !editor.entity || !editor.form) {
    return <BackofficeLoadingState />;
  }

  const scribe = editor.entity;
  const { form, setForm } = editor;

  return (
    <div className="max-w-3xl space-y-6">
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-2">
          <Link href="/backoffice/scribes" className="text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <h1 className="text-xl font-semibold">{scribe.name}</h1>
          {scribe.period_display && <Badge variant="secondary">{scribe.period_display}</Badge>}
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

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="scribe-name">{t('scribesDetail.labelName')}</Label>
          <Input
            id="scribe-name"
            value={form.name}
            onChange={(e) => setForm({ name: e.target.value })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="scribe-scriptorium">{t('scribesDetail.labelScriptorium')}</Label>
          <PlaceCombobox
            id="scribe-scriptorium"
            value={form.scriptorium}
            selectedLabel={
              form.scriptorium === scribe.scriptorium ? scribe.scriptorium_display : undefined
            }
            onChange={(placeId) => setForm({ scriptorium: placeId })}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="scribe-period">{t('scribesDetail.labelPeriod')}</Label>
          <Select
            value={String(form.period ?? '__none')}
            onValueChange={(val) => {
              const next = val === '__none' ? null : Number(val);
              setForm({
                period: next,
                probable_dates: form.probable_dates.filter((dateId) => dateId !== next),
              });
            }}
          >
            <SelectTrigger id="scribe-period">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="__none">{t('scribesDetail.selectNoPeriod')}</SelectItem>
              {(dates ?? []).map((d) => (
                <SelectItem key={d.id} value={String(d.id)}>
                  {d.date}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="scribe-probable-dates">{t('scribesDetail.labelProbableDates')}</Label>
          <DateListField
            id="scribe-probable-dates"
            value={form.probable_dates}
            dates={dates}
            attributed={form.period}
            onChange={(value) => setForm({ probable_dates: value })}
          />
        </div>
        <div className="col-span-2 space-y-1.5">
          <Label htmlFor="scribe-dating-notes">{t('scribesDetail.labelDatingNotes')}</Label>
          <textarea
            id="scribe-dating-notes"
            value={form.dating_notes}
            onChange={(e) => setForm({ dating_notes: e.target.value })}
            className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
          />
        </div>
      </div>

      {/* Quick links */}
      {/* The import's placeholder scribe (pk < 1) has no public page. */}
      {id >= 1 && (
        <div className="flex items-center gap-2">
          <Link href={`/scribes/${id}`} target="_blank">
            <Button variant="outline" size="sm" className="h-7 text-xs gap-1">
              <ExternalLink className="h-3 w-3" />
              {t('scribesDetail.viewPublicProfile')}
            </Button>
          </Link>
        </div>
      )}

      {/* Hands list */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-medium">
            {t('scribesDetail.handsSection', { count: hands?.length ?? 0 })}
          </h3>
        </div>
        {handsFailed ? (
          <BackofficeInlineError
            message={t('scribesDetail.handsLoadFailed')}
            retrying={handsFetching}
            onRetry={() => refetchHands()}
          />
        ) : hands?.length === 0 ? (
          <div className="rounded-md border border-dashed p-6 text-center text-muted-foreground text-sm">
            {t('scribesDetail.noHands')}
          </div>
        ) : (
          <div className="rounded-md border divide-y">
            {hands?.map((hand) => (
              <Link
                key={hand.id}
                href={`/backoffice/hands/${hand.id}`}
                className="flex items-center gap-3 px-4 py-3 hover:bg-accent/50 transition-colors group"
              >
                <PenTool className="h-4 w-4 text-muted-foreground shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium">{hand.name}</p>
                  <p className="text-xs text-muted-foreground truncate">{hand.item_part_display}</p>
                  <div className="flex items-center gap-3 mt-1">
                    {hand.date_display && (
                      <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        {hand.date_display}
                      </span>
                    )}
                    {hand.place_display && (
                      <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                        <MapPin className="h-3 w-3" />
                        {hand.place_display}
                      </span>
                    )}
                    {hand.item_part_images?.length > 0 && (
                      <span className="text-[10px] text-muted-foreground">
                        {hand.item_part_images.length} image
                        {hand.item_part_images.length !== 1 ? 's' : ''}
                      </span>
                    )}
                  </div>
                </div>
                {hand.script_name && (
                  <Badge variant="outline" className="text-xs shrink-0">
                    {hand.script_name}
                  </Badge>
                )}
                <ExternalLink className="h-3.5 w-3.5 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
              </Link>
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={t('scribesDetail.deleteTitle', { name: scribe.name })}
        description={t('scribesDetail.deleteDescription')}
        confirmLabel={t('scribesDetail.deleteConfirm')}
        loading={editor.isDeleting}
        onConfirm={editor.remove}
      />
    </div>
  );
}
