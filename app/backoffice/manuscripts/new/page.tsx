'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { useMutation } from '@tanstack/react-query';
import { useAuth } from '@/contexts/auth-context';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Loader2, AlertCircle } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { DateCombobox } from '@/components/backoffice/common/date-combobox';
import { FieldLabel } from '@/components/backoffice/common/help-tooltip';
import { DateListField } from '@/components/backoffice/common/date-list-field';
import { BackofficeInlineError } from '@/components/backoffice/common/query-state';
import {
  createHistoricalItem,
  createItemPart,
  createCurrentItem,
  deleteHistoricalItem,
  deleteCurrentItem,
} from '@/services/backoffice/manuscripts';
import { formatApiError, toastApiError } from '@/lib/backoffice/format-api-error';
import { walkPaginated } from '@/lib/backoffice/walk-paginated';
import { toast } from 'sonner';
import type { CurrentItemOption, Repository } from '@/types/backoffice';
import { useModelLabels } from '@/contexts/model-labels-context';
import { useDates, useItemTypes, useRepositories } from '@/hooks/backoffice/use-lookups';

export default function NewManuscriptPage() {
  const t = useTranslations('backoffice');
  const { isAuthenticated } = useAuth();
  const router = useRouter();
  const { getLabel } = useModelLabels();

  const { data: itemTypes } = useItemTypes();
  const { data: dates } = useDates();
  const historicalItemLabel = getLabel('historicalItem');
  const shelfmarkLabel = getLabel('fieldShelfmark');

  // Location fields
  const [repository, setRepository] = useState('');
  const [shelfmark, setShelfmark] = useState('');
  const [locus, setLocus] = useState('');

  // Historical identity fields
  const [pickedType, setType] = useState('');
  const type = pickedType || itemTypes?.[0]?.value || '';
  const [language, setLanguage] = useState('');
  const [date, setDate] = useState<number | null>(null);
  const [probableDates, setProbableDates] = useState<number[]>([]);
  const [datingNotes, setDatingNotes] = useState('');

  const {
    data: repositoriesData,
    isError: repositoriesFailed,
    isFetching: repositoriesFetching,
    refetch: refetchRepositories,
  } = useRepositories();

  const repositories: Repository[] = repositoriesData ?? [];

  const createMut = useMutation({
    mutationFn: async () => {
      if (!isAuthenticated) throw new Error('Not authenticated');

      let createdCurrentItemId: number | null = null;
      let createdHistoricalItemId: number | null = null;

      try {
        // Step 1: Find or create CurrentItem (if repository & shelfmark provided).
        // Walk all pages — `limit: 500` was silently capped at DRF's max_limit
        // (100), so for repositories with >100 current items the find could
        // miss an existing match and create a duplicate `(repository, shelfmark)`
        // row. The endpoint doesn't expose `?shelfmark=` filtering, so a full
        // walk is the only correct option.
        let currentItemId: number | null = null;
        if (repository && shelfmark.trim()) {
          const existing = await walkPaginated<CurrentItemOption>(
            `/api/v1/manuscripts/management/current-items/?repository=${Number(repository)}&limit=100`
          );
          const match = existing.find(
            (ci) => ci.shelfmark.toLowerCase() === shelfmark.trim().toLowerCase()
          );
          if (match) {
            currentItemId = match.id;
          } else {
            const newCi = await createCurrentItem({
              repository: Number(repository),
              shelfmark: shelfmark.trim(),
            });
            currentItemId = newCi.id;
            createdCurrentItemId = newCi.id;
          }
        }

        // Step 2: Create HistoricalItem
        const normalizedDatingNotes = datingNotes.trim();
        const historicalItem = await createHistoricalItem({
          type,
          language: language || undefined,
          date: date ?? undefined,
          probable_dates: probableDates,
          dating_notes: normalizedDatingNotes || undefined,
        });
        createdHistoricalItemId = historicalItem.id;

        // Step 3: Create ItemPart linking them
        if (currentItemId != null) {
          await createItemPart({
            historical_item: historicalItem.id,
            current_item: currentItemId,
            current_item_locus: locus.trim() || '',
          });
        }

        return historicalItem;
      } catch (err) {
        const cleanupFailures: string[] = [];

        if (createdHistoricalItemId != null) {
          try {
            await deleteHistoricalItem(createdHistoricalItemId);
          } catch {
            cleanupFailures.push(historicalItemLabel.toLowerCase());
          }
        }

        if (createdCurrentItemId != null) {
          try {
            await deleteCurrentItem(createdCurrentItemId);
          } catch {
            cleanupFailures.push('item');
          }
        }

        if (cleanupFailures.length > 0) {
          throw new Error(
            `${formatApiError(err)} Automatic cleanup also failed for the ${cleanupFailures.join(
              ' and '
            )}.`
          );
        }
        throw err;
      }
    },
    onSuccess: (data) => {
      toast.success(t('manuscriptsNew.toastCreated', { label: historicalItemLabel }));
      router.push(`/backoffice/manuscripts/${data.id}`);
    },
    onError: (err) => {
      toastApiError(
        t('manuscriptsNew.toastFailedCreate', { label: historicalItemLabel.toLowerCase() }),
        err
      );
    },
  });

  const showShelfmarkWarning = repository && !shelfmark.trim();

  return (
    <div className="max-w-lg space-y-6">
      <div className="flex items-center gap-2">
        <Link
          href="/backoffice/manuscripts"
          className="text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <h1 className="text-xl font-semibold">
          {t('manuscriptsNew.pageTitle', { label: historicalItemLabel })}
        </h1>
      </div>

      {/* Section 1: Physical Location */}
      <div className="space-y-4 rounded-lg border p-6">
        <div>
          <h2 className="text-sm font-medium">{t('manuscriptsNew.sectionLocationTitle')}</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t('manuscriptsNew.sectionLocationDesc')}
          </p>
        </div>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <FieldLabel helpField="currentLocation.repository">
              {t('manuscriptsNew.fieldRepository')}
            </FieldLabel>
            <Select value={repository} onValueChange={setRepository}>
              <SelectTrigger>
                <SelectValue placeholder={t('manuscriptsNew.repositoryPlaceholder')} />
              </SelectTrigger>
              <SelectContent>
                {repositories.map((r) => (
                  <SelectItem key={r.id} value={String(r.id)}>
                    {r.label || r.name}
                    {r.place_display ? ` (${r.place_display})` : ''}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {repositoriesData?.length === 0 && (
              <p className="text-xs text-muted-foreground">
                {t.rich('manuscriptsNew.noRepositories', {
                  link: (chunks) => (
                    <Link href="/backoffice/repositories" className="text-primary underline">
                      {chunks}
                    </Link>
                  ),
                })}
              </p>
            )}
            {repositoriesFailed && (
              <BackofficeInlineError
                message={t('repositories.loadFailed')}
                retrying={repositoriesFetching}
                onRetry={() => refetchRepositories()}
              />
            )}
          </div>

          <div className="space-y-1.5">
            <FieldLabel helpField="currentLocation.shelfmark">{shelfmarkLabel}</FieldLabel>
            <Input
              value={shelfmark}
              onChange={(e) => setShelfmark(e.target.value)}
              placeholder={t('manuscriptsNew.shelfmarkPlaceholder')}
            />
            {showShelfmarkWarning && (
              <p className="text-xs text-amber-600 flex items-center gap-1 mt-1">
                <AlertCircle className="h-3 w-3" />
                {t('manuscriptsNew.shelfmarkWarning', {
                  shelfmark: shelfmarkLabel.toLowerCase(),
                  item: historicalItemLabel.toLowerCase(),
                })}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <FieldLabel helpField="itemPart.locus">
              {t('manuscriptsNew.fieldLocus')}{' '}
              <span className="text-muted-foreground font-normal">
                {t('manuscriptsNew.locusOptional')}
              </span>
            </FieldLabel>
            <Input
              value={locus}
              onChange={(e) => setLocus(e.target.value)}
              placeholder={t('manuscriptsNew.locusPlaceholder')}
            />
          </div>
        </div>
      </div>

      {/* Section 2: Historical Identity */}
      <div className="space-y-4 rounded-lg border p-6">
        <div>
          <h2 className="text-sm font-medium">{t('manuscriptsNew.sectionIdentityTitle')}</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {t('manuscriptsNew.sectionIdentityDesc')}
          </p>
        </div>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <FieldLabel helpField="manuscript.type">{t('manuscriptsNew.fieldType')}</FieldLabel>
            <Select value={type} onValueChange={setType}>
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
            <FieldLabel helpField="manuscript.language">
              {t('manuscriptsNew.fieldLanguage')}{' '}
              <span className="text-muted-foreground font-normal">
                {t('manuscriptsNew.languageOptional')}
              </span>
            </FieldLabel>
            <Input
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              placeholder={t('manuscriptsNew.languagePlaceholder')}
            />
          </div>

          <div className="space-y-1.5">
            <FieldLabel helpField="manuscript.date" htmlFor="new-item-date">
              {t('manuscriptsNew.fieldAttributedDate')}{' '}
              <span className="text-muted-foreground font-normal">
                {t('manuscriptsNew.fieldDate')}
              </span>
            </FieldLabel>
            <DateCombobox
              id="new-item-date"
              value={date}
              onChange={(next) => {
                setDate(next);
                setProbableDates((prev) => prev.filter((dateId) => dateId !== next));
              }}
            />
          </div>

          <div className="space-y-1.5">
            <FieldLabel helpField="manuscript.probableDates" htmlFor="new-item-probable-dates">
              {t('manuscriptsNew.fieldProbableDates')}{' '}
              <span className="text-muted-foreground font-normal">
                {t('manuscriptsNew.probableDatesOptional')}
              </span>
            </FieldLabel>
            <DateListField
              id="new-item-probable-dates"
              value={probableDates}
              dates={dates}
              attributed={date ? Number(date) : null}
              onChange={setProbableDates}
            />
          </div>

          <div className="space-y-1.5">
            <FieldLabel helpField="manuscript.datingNotes">
              {t('manuscriptsNew.fieldDatingNotes')}{' '}
              <span className="text-muted-foreground font-normal">
                {t('manuscriptsNew.datingNotesOptional')}
              </span>
            </FieldLabel>
            <textarea
              value={datingNotes}
              onChange={(e) => setDatingNotes(e.target.value)}
              placeholder={t('manuscriptsNew.datingNotesPlaceholder')}
              className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>
        </div>
      </div>

      <Button
        onClick={() => createMut.mutate()}
        disabled={createMut.isPending || !type}
        className="w-full"
      >
        {createMut.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
        {t('manuscriptsNew.createButton')}
      </Button>
    </div>
  );
}
