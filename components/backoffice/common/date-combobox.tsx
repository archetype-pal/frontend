'use client';

import { useId, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useTranslations } from 'next-intl';
import { Check, ChevronsUpDown, Plus, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { BackofficeInlineError } from '@/components/backoffice/common/query-state';
import { useDates } from '@/hooks/backoffice/use-lookups';
import { createDate } from '@/services/backoffice/manuscripts';
import { backofficeKeys } from '@/lib/backoffice/query-keys';
import { toastApiError } from '@/lib/backoffice/format-api-error';
import {
  formatYears,
  matchDates,
  normalizeDateLabel,
  yearsFromLabel,
} from '@/lib/backoffice/date-years';
import type { BackofficeDate } from '@/types/backoffice';

interface DateComboboxProps {
  value: number | null;
  onChange: (dateId: number | null) => void;
  /** Display label for the selected value while the date list is not loaded. */
  selectedLabel?: string | null;
  /** Id for the trigger button, so a `<Label htmlFor>` names the control. */
  id?: string;
  /** For a field that adds to a list: the dates not to offer. Drops "None" too. */
  exclude?: readonly number[];
  placeholder?: string;
}

/**
 * Picker over the shared date list (archetype-pal/frontend#338): searches by
 * label and by overlapping years, and creates a missing date in place.
 */
export function DateCombobox({
  value,
  onChange,
  selectedLabel,
  id,
  exclude,
  placeholder,
}: DateComboboxProps) {
  const t = useTranslations('backoffice.dateCombobox');
  const tCommon = useTranslations('common');
  const queryClient = useQueryClient();
  const formId = useId();
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  // The search text is also the new date's label, so the list keeps showing
  // possible duplicates while the form is filled in.
  const [text, setText] = useState('');
  // Null follows the label; a string is what the editor typed over it.
  const [minInput, setMinInput] = useState<string | null>(null);
  const [maxInput, setMaxInput] = useState<string | null>(null);

  const { data: dates, isError, isFetching, refetch } = useDates();

  const label = text.trim();
  const labelYears = yearsFromLabel(label);
  const minYear = minInput ?? String(labelYears?.min ?? '');
  const maxYear = maxInput ?? String(labelYears?.max ?? '');
  const hasYears = minYear !== '' && maxYear !== '';
  const yearsReversed = hasYears && Number(minYear) > Number(maxYear);
  const formYears =
    hasYears && !yearsReversed ? { min: Number(minYear), max: Number(maxYear) } : null;
  const years = creating ? formYears : labelYears;

  const offered = (dates ?? []).filter((d) => !exclude?.includes(d.id));
  const { overlapping, named } = matchDates(offered, label, years);
  const labelExists = (dates ?? []).some(
    (d) => normalizeDateLabel(d.date) === normalizeDateLabel(label)
  );
  const displayValue =
    value != null ? (dates?.find((d) => d.id === value)?.date ?? selectedLabel ?? null) : null;

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) {
      setText('');
      setCreating(false);
    }
  };

  const select = (dateId: number | null) => {
    onChange(dateId);
    handleOpenChange(false);
  };

  const startCreating = () => {
    setMinInput(null);
    setMaxInput(null);
    setCreating(true);
  };

  const createMut = useMutation({
    mutationFn: (payload: Omit<BackofficeDate, 'id'>) => createDate(payload),
    onSuccess: (created) => {
      toast.success(t('created'));
      // Listed right away, so the field can name it before the refetch lands.
      queryClient.setQueryData<BackofficeDate[]>(backofficeKeys.dates.all(), (old) =>
        old ? [...old, created] : old
      );
      queryClient.invalidateQueries({ queryKey: backofficeKeys.dates.all() });
      select(created.id);
    },
    onError: (err) => {
      toastApiError(t('createFailed'), err);
    },
  });

  const renderDate = (d: BackofficeDate) => (
    <CommandItem key={d.id} value={String(d.id)} onSelect={() => select(d.id)}>
      <Check className={cn('mr-2 h-4 w-4', value === d.id ? 'opacity-100' : 'opacity-0')} />
      <span className="min-w-0 break-words">{d.date}</span>{' '}
      {years && d.min_weight === years.min && d.max_weight === years.max && (
        <Badge variant="secondary" className="ml-2 shrink-0 font-normal">
          {t('sameYears')}
        </Badge>
      )}{' '}
      <span className="ml-auto shrink-0 pl-3 text-xs tabular-nums text-muted-foreground">
        {formatYears({ min: d.min_weight, max: d.max_weight })}
      </span>
    </CommandItem>
  );

  return (
    // Modal: inside a Dialog, the Dialog's scroll lock would otherwise block scrolling the list.
    <Popover modal open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          type="button"
          variant="outline"
          // Radix's PopoverTrigger sets aria-controls while the list is open.
          // oxlint-disable-next-line jsx-a11y/role-has-required-aria-props
          role="combobox"
          aria-expanded={open}
          className={cn(
            'w-full justify-between font-normal',
            !displayValue && 'text-muted-foreground'
          )}
        >
          <span className="truncate">{displayValue ?? placeholder ?? t('selectPlaceholder')}</span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="max-h-(--radix-popover-content-available-height) w-[26rem] max-w-[calc(100vw-2rem)] overflow-y-auto p-0"
        align="start"
      >
        <Command
          shouldFilter={false}
          // Opens on the current date, so Enter keeps it rather than picking "None".
          defaultValue={value != null ? String(value) : undefined}
          className="h-auto"
        >
          <CommandInput value={text} onValueChange={setText} placeholder={t('searchPlaceholder')} />
          {/* The scroll padding keeps the highlighted date clear of the sticky create option. */}
          <CommandList className={cn(creating ? 'max-h-40' : 'scroll-pb-12')}>
            {!dates ? (
              <div className="p-3 text-sm text-muted-foreground">
                {isError ? (
                  <BackofficeInlineError
                    message={t('loadFailed')}
                    retrying={isFetching}
                    onRetry={() => refetch()}
                  />
                ) : (
                  tCommon('loading')
                )}
              </div>
            ) : (
              <>
                {overlapping.length > 0 && years && (
                  <CommandGroup heading={t('overlapping', { years: formatYears(years) })}>
                    {overlapping.map(renderDate)}
                  </CommandGroup>
                )}
                {(!label || named.length > 0) && (
                  <CommandGroup>
                    {!label && !exclude && (
                      <CommandItem value="__none__" onSelect={() => select(null)}>
                        <Check
                          className={cn(
                            'mr-2 h-4 w-4',
                            value == null ? 'opacity-100' : 'opacity-0'
                          )}
                        />
                        <span className="text-muted-foreground">{t('none')}</span>
                      </CommandItem>
                    )}
                    {named.map(renderDate)}
                  </CommandGroup>
                )}
                {label && overlapping.length === 0 && named.length === 0 && (
                  <p className="py-4 text-center text-sm text-muted-foreground">{t('noResults')}</p>
                )}
                {!creating && !labelExists && (
                  <CommandGroup className="sticky bottom-0 border-t bg-popover">
                    <CommandItem
                      value="__create__"
                      onSelect={startCreating}
                      className="text-primary"
                    >
                      <Plus className="mr-2 h-4 w-4" />
                      {label ? t('createNamed', { label }) : t('createNew')}
                    </CommandItem>
                  </CommandGroup>
                )}
              </>
            )}
          </CommandList>
        </Command>
        {creating && (
          <form
            className="space-y-3 border-t p-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (!label || !formYears || labelExists || createMut.isPending) return;
              createMut.mutate({
                date: label,
                min_weight: formYears.min,
                max_weight: formYears.max,
              });
            }}
          >
            <div className="grid grid-cols-[1fr_5.5rem_5.5rem] gap-2">
              <div className="space-y-1.5">
                <Label htmlFor={`${formId}-label`}>{t('fieldLabel')}</Label>
                <Input
                  id={`${formId}-label`}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  maxLength={100}
                  className="h-8 text-sm"
                  autoFocus
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`${formId}-min`}>{t('fieldMinYear')}</Label>
                <Input
                  id={`${formId}-min`}
                  type="number"
                  step={1}
                  value={minYear}
                  onChange={(e) => setMinInput(e.target.value)}
                  aria-invalid={yearsReversed}
                  className="h-8 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`${formId}-max`}>{t('fieldMaxYear')}</Label>
                <Input
                  id={`${formId}-max`}
                  type="number"
                  step={1}
                  value={maxYear}
                  onChange={(e) => setMaxInput(e.target.value)}
                  aria-invalid={yearsReversed}
                  className="h-8 text-sm"
                />
              </div>
            </div>
            {labelExists || yearsReversed ? (
              <p role="alert" className="text-xs text-destructive">
                {labelExists ? t('alreadyListed') : t('yearsReversed')}
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">{t('createHint')}</p>
            )}
            <div className="flex gap-2">
              <Button
                type="submit"
                size="sm"
                className="h-7 text-xs"
                disabled={!label || !formYears || labelExists || createMut.isPending}
              >
                {createMut.isPending && <Loader2 className="h-3 w-3 mr-1 animate-spin" />}
                {t('createAndSelect')}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-xs"
                onClick={() => setCreating(false)}
              >
                {tCommon('cancel')}
              </Button>
            </div>
          </form>
        )}
      </PopoverContent>
    </Popover>
  );
}
