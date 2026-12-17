'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useTranslations } from 'next-intl';
import { Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/backoffice/common/confirm-dialog';
import { DateCombobox } from '@/components/backoffice/common/date-combobox';
import { DateListField } from '@/components/backoffice/common/date-list-field';
import { FieldLabel, HelpTooltip } from '@/components/backoffice/common/help-tooltip';
import { BackofficeInlineError } from '@/components/backoffice/common/query-state';
import { useAuth } from '@/contexts/auth-context';
import { useDates } from '@/hooks/backoffice/use-lookups';
import {
  createText,
  createTextItemPart,
  deleteTextItemPart,
  getText,
  updateText,
  updateTextItemPart,
} from '@/services/backoffice/manuscripts';
import { backofficeKeys } from '@/lib/backoffice/query-keys';
import { toastApiError } from '@/lib/backoffice/format-api-error';
import type { TextItemPart } from '@/types/backoffice';
import { TextCombobox, type TextChoice } from './text-combobox';

interface ItemPartContentsSectionProps {
  historicalItemId: number;
  itemPartId: number;
  itemPartLabel: string;
  links: TextItemPart[];
}

export function ItemPartContentsSection({
  historicalItemId,
  itemPartId,
  itemPartLabel,
  links,
}: ItemPartContentsSectionProps) {
  const t = useTranslations('backoffice');
  const tCommon = useTranslations('common');
  const queryClient = useQueryClient();
  const [addOpen, setAddOpen] = useState(false);
  const [editTargetId, setEditTargetId] = useState<number | null>(null);
  const editTarget = links.find((link) => link.id === editTargetId) ?? null;
  const [removeTarget, setRemoveTarget] = useState<TextItemPart | null>(null);

  const removeMut = useMutation({
    mutationFn: (linkId: number) => deleteTextItemPart(linkId),
    onSuccess: () => {
      toast.success(t('manuscriptsDetail.textRemoved'));
      queryClient.invalidateQueries({
        queryKey: backofficeKeys.manuscripts.detail(historicalItemId),
      });
      queryClient.invalidateQueries({ queryKey: backofficeKeys.texts.all() });
      setRemoveTarget(null);
    },
    onError: (err) => {
      toastApiError(t('manuscriptsDetail.textRemoveFailed'), err);
    },
  });

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <p className="text-xs font-medium text-muted-foreground">
          {t('manuscriptsDetail.contentsHeading', { count: links.length })}
        </p>
        <Button
          variant="outline"
          size="sm"
          className="h-7 gap-1 text-xs"
          onClick={() => setAddOpen(true)}
        >
          <Plus className="h-3 w-3" />
          {t('manuscriptsDetail.addText')}
        </Button>
      </div>

      {links.length > 0 ? (
        <div className="overflow-x-auto rounded-md border">
          <table className="w-full text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr className="border-b">
                <th scope="col" className="px-3 py-1.5 text-left font-medium">
                  <span className="inline-flex items-center gap-1">
                    {t('manuscriptsNew.fieldLocus')}
                    <HelpTooltip field="contents.locus" variant="header" />
                  </span>
                </th>
                <th scope="col" className="px-3 py-1.5 text-left font-medium">
                  <span className="inline-flex items-center gap-1">
                    {t('manuscriptsDetail.contentsText')}
                    <HelpTooltip field="contents.text" variant="header" />
                  </span>
                </th>
                <th scope="col" className="px-3 py-1.5 text-left font-medium">
                  <span className="inline-flex items-center gap-1">
                    {t('manuscriptsDetail.textDate')}
                    <HelpTooltip field="contents.textDate" variant="header" />
                  </span>
                </th>
                <th scope="col" className="px-3 py-1.5 text-left font-medium">
                  <span className="inline-flex items-center gap-1">
                    {t('manuscriptsDetail.copyDate')}
                    <HelpTooltip field="contents.copyDate" variant="header" />
                  </span>
                </th>
                <th scope="col" className="w-px px-2 py-1.5">
                  <span className="sr-only">{t('manuscriptsDetail.contentsActions')}</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {links.map((link) => (
                <tr key={link.id}>
                  <td className="px-3 py-2 text-muted-foreground">{link.locus}</td>
                  <td className="px-3 py-2 font-medium">{link.text_name}</td>
                  <td className="px-3 py-2">{link.text_date_display}</td>
                  <td className="px-3 py-2">{link.copy_date_display}</td>
                  <td className="whitespace-nowrap px-2 py-1 text-right">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 text-muted-foreground"
                      onClick={() => setEditTargetId(link.id)}
                      aria-label={t('manuscriptsDetail.editTextAria', {
                        name: link.text_name,
                        part: itemPartLabel,
                      })}
                    >
                      <Pencil className="h-3 w-3" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-6 w-6 text-muted-foreground hover:text-destructive"
                      onClick={() => setRemoveTarget(link)}
                      aria-label={t('manuscriptsDetail.removeTextAria', {
                        name: link.text_name,
                        part: itemPartLabel,
                      })}
                    >
                      <Trash2 className="h-3 w-3" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground italic">{t('manuscriptsDetail.noTextsYet')}</p>
      )}

      {addOpen && (
        <AddTextDialog
          historicalItemId={historicalItemId}
          itemPartId={itemPartId}
          onOpenChange={setAddOpen}
        />
      )}
      {editTarget && (
        <EditTextDialog
          key={editTarget.id}
          historicalItemId={historicalItemId}
          link={editTarget}
          onOpenChange={(open) => {
            if (!open) setEditTargetId(null);
          }}
        />
      )}

      <ConfirmDialog
        open={!!removeTarget}
        onOpenChange={(open) => {
          if (!open) setRemoveTarget(null);
        }}
        title={t('manuscriptsDetail.removeTextTitle')}
        description={t('manuscriptsDetail.removeTextDescription', {
          name: removeTarget?.text_name ?? '',
        })}
        confirmLabel={tCommon('remove')}
        loading={removeMut.isPending}
        onConfirm={() => {
          if (removeTarget) removeMut.mutate(removeTarget.id);
        }}
      />
    </div>
  );
}

function AddTextDialog({
  historicalItemId,
  itemPartId,
  onOpenChange,
}: {
  historicalItemId: number;
  itemPartId: number;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('backoffice');
  const tCommon = useTranslations('common');
  const queryClient = useQueryClient();
  const [choice, setChoice] = useState<TextChoice | null>(null);
  const [textDate, setTextDate] = useState<number | null>(null);
  const [copyDate, setCopyDate] = useState<number | null>(null);
  const [locus, setLocus] = useState('');

  const createMut = useMutation({
    mutationFn: async (picked: TextChoice) => {
      let textId = picked.id;
      if (textId === null) {
        const created = await createText({ name: picked.name, date: textDate });
        textId = created.id;
        setChoice({ id: created.id, name: created.name });
      }
      return createTextItemPart({
        item_part: itemPartId,
        text: textId,
        copy_date: copyDate,
        locus: locus.trim(),
      });
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: backofficeKeys.texts.all() });
    },
    onSuccess: () => {
      toast.success(t('manuscriptsDetail.textAdded'));
      queryClient.invalidateQueries({
        queryKey: backofficeKeys.manuscripts.detail(historicalItemId),
      });
      onOpenChange(false);
    },
    onError: (err) => {
      toastApiError(t('manuscriptsDetail.textAddFailed'), err);
    },
  });

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!createMut.isPending) onOpenChange(open);
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t('manuscriptsDetail.addText')}</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <div className="space-y-1.5">
            <FieldLabel required htmlFor="new-text-picker" helpField="contents.text">
              {t('manuscriptsDetail.contentsText')}
            </FieldLabel>
            <TextCombobox id="new-text-picker" value={choice} onChange={setChoice} />
          </div>
          {choice?.id === null && (
            <div className="space-y-1.5">
              <FieldLabel htmlFor="new-text-date" helpField="contents.textDate">
                {t('manuscriptsDetail.textDate')}
              </FieldLabel>
              <DateCombobox id="new-text-date" value={textDate} onChange={setTextDate} />
            </div>
          )}
          <div className="space-y-1.5">
            <FieldLabel htmlFor="new-text-copy-date" helpField="contents.copyDate">
              {t('manuscriptsDetail.copyDate')}
            </FieldLabel>
            <DateCombobox id="new-text-copy-date" value={copyDate} onChange={setCopyDate} />
          </div>
          <div className="space-y-1.5">
            <FieldLabel htmlFor="new-text-locus" helpField="contents.locus">
              {t('manuscriptsNew.fieldLocus')}
            </FieldLabel>
            <Input
              id="new-text-locus"
              value={locus}
              maxLength={60}
              onChange={(e) => setLocus(e.target.value)}
              placeholder={t('manuscriptsNew.locusPlaceholder')}
            />
          </div>
        </DialogBody>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={createMut.isPending}
          >
            {tCommon('cancel')}
          </Button>
          <Button
            onClick={() => {
              if (choice && !createMut.isPending) createMut.mutate(choice);
            }}
            disabled={!choice}
          >
            {createMut.isPending && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
            {tCommon('add')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function EditTextDialog({
  historicalItemId,
  link,
  onOpenChange,
}: {
  historicalItemId: number;
  link: TextItemPart;
  onOpenChange: (open: boolean) => void;
}) {
  const t = useTranslations('backoffice');
  const tCommon = useTranslations('common');
  const { isAuthenticated } = useAuth();
  const queryClient = useQueryClient();
  const [name, setName] = useState(link.text_name);
  const [textDate, setTextDate] = useState(link.text_date);
  const [copyDate, setCopyDate] = useState(link.copy_date);
  const [locus, setLocus] = useState(link.locus);
  const [probableDates, setProbableDates] = useState(link.text_probable_dates ?? []);
  const [datingNotes, setDatingNotes] = useState(link.text_dating_notes ?? '');
  const { data: dates } = useDates();

  const {
    data: text,
    isError: textFailed,
    isFetching: textFetching,
    refetch: refetchText,
  } = useQuery({
    queryKey: backofficeKeys.texts.detail(link.text),
    queryFn: () => getText(link.text),
    enabled: isAuthenticated,
  });
  const otherParts = (text?.item_part_count ?? 1) - 1;

  const trimmedName = name.trim();
  const trimmedLocus = locus.trim();
  const savedProbableDates = link.text_probable_dates ?? [];
  const probableDatesChanged =
    probableDates.length !== savedProbableDates.length ||
    probableDates.some((dateId) => !savedProbableDates.includes(dateId));
  const datingNotesChanged = datingNotes !== (link.text_dating_notes ?? '');
  const textChanged =
    trimmedName !== link.text_name ||
    textDate !== link.text_date ||
    probableDatesChanged ||
    datingNotesChanged;
  const linkChanged = copyDate !== link.copy_date || trimmedLocus !== link.locus;

  const saveMut = useMutation({
    mutationFn: async () => {
      if (textChanged) {
        await updateText(link.text, {
          name: trimmedName,
          date: textDate,
          ...(probableDatesChanged ? { probable_dates: probableDates } : {}),
          ...(datingNotesChanged ? { dating_notes: datingNotes } : {}),
        });
      }
      if (linkChanged) {
        await updateTextItemPart(link.id, { copy_date: copyDate, locus: trimmedLocus });
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({
        queryKey: textChanged
          ? backofficeKeys.manuscripts.all()
          : backofficeKeys.manuscripts.detail(historicalItemId),
      });
      queryClient.invalidateQueries({ queryKey: backofficeKeys.texts.all() });
    },
    onSuccess: () => {
      toast.success(t('manuscriptsDetail.textUpdated'));
      onOpenChange(false);
    },
    onError: (err) => {
      toastApiError(t('manuscriptsDetail.textUpdateFailed'), err);
    },
  });

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!saveMut.isPending) onOpenChange(open);
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t('manuscriptsDetail.editTextTitle')}</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <div className="space-y-1.5">
            <FieldLabel required htmlFor="edit-text-name" helpField="contents.text">
              {t('manuscriptsDetail.textName')}
            </FieldLabel>
            <Input
              id="edit-text-name"
              value={name}
              maxLength={200}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <FieldLabel htmlFor="edit-text-date" helpField="contents.textDate">
              {t('manuscriptsDetail.textDate')}
            </FieldLabel>
            <DateCombobox
              id="edit-text-date"
              value={textDate}
              selectedLabel={textDate === link.text_date ? link.text_date_display : undefined}
              onChange={(next) => {
                setTextDate(next);
                setProbableDates((prev) => prev.filter((dateId) => dateId !== next));
              }}
            />
          </div>
          <div className="space-y-1.5">
            <FieldLabel htmlFor="edit-text-probable-dates" helpField="contents.probableDates">
              {t('manuscriptsDetail.textProbableDates')}
            </FieldLabel>
            <DateListField
              id="edit-text-probable-dates"
              value={probableDates}
              dates={dates}
              attributed={textDate}
              onChange={setProbableDates}
            />
          </div>
          <div className="space-y-1.5">
            <FieldLabel htmlFor="edit-text-dating-notes" helpField="contents.datingNotes">
              {t('manuscriptsDetail.textDatingNotes')}
            </FieldLabel>
            <textarea
              id="edit-text-dating-notes"
              value={datingNotes}
              onChange={(e) => setDatingNotes(e.target.value)}
              className="min-h-20 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>
          {otherParts > 0 && (
            <p className="text-xs text-muted-foreground">
              {t('manuscriptsDetail.textSharedNote', { count: otherParts })}
            </p>
          )}
          {textFailed && (
            <BackofficeInlineError
              message={t('manuscriptsDetail.textLoadFailed')}
              retrying={textFetching}
              onRetry={() => refetchText()}
            />
          )}
          <div className="space-y-1.5">
            <FieldLabel htmlFor="edit-text-copy-date" helpField="contents.copyDate">
              {t('manuscriptsDetail.copyDate')}
            </FieldLabel>
            <DateCombobox
              id="edit-text-copy-date"
              value={copyDate}
              selectedLabel={copyDate === link.copy_date ? link.copy_date_display : undefined}
              onChange={setCopyDate}
            />
          </div>
          <div className="space-y-1.5">
            <FieldLabel htmlFor="edit-text-locus" helpField="contents.locus">
              {t('manuscriptsNew.fieldLocus')}
            </FieldLabel>
            <Input
              id="edit-text-locus"
              value={locus}
              maxLength={60}
              onChange={(e) => setLocus(e.target.value)}
              placeholder={t('manuscriptsNew.locusPlaceholder')}
            />
          </div>
        </DialogBody>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saveMut.isPending}
          >
            {tCommon('cancel')}
          </Button>
          <Button
            onClick={() => {
              if (!saveMut.isPending) saveMut.mutate();
            }}
            disabled={!trimmedName || (!textChanged && !linkChanged)}
          >
            {saveMut.isPending && <Loader2 className="h-4 w-4 mr-1 animate-spin" />}
            {tCommon('save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
