'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { Slot } from '@radix-ui/react-slot';
import { Check, ChevronsUpDown, Plus } from 'lucide-react';
import { RemoveScroll } from 'react-remove-scroll';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { useAuth } from '@/contexts/auth-context';
import { getTexts } from '@/services/backoffice/manuscripts';
import { backofficeKeys } from '@/lib/backoffice/query-keys';
import { useDebouncedSearch } from '@/hooks/backoffice/use-debounced-search';
import type { BackofficeText } from '@/types/backoffice';

const SEARCH_LIMIT = 50;

export interface TextChoice {
  id: number | null;
  name: string;
}

interface TextComboboxProps {
  id?: string;
  value: TextChoice | null;
  onChange: (choice: TextChoice) => void;
}

export function TextCombobox({ id, value, onChange }: TextComboboxProps) {
  const { isAuthenticated } = useAuth();
  const t = useTranslations('backoffice');
  const [open, setOpen] = useState(false);
  const { searchInput, setSearchInput, search } = useDebouncedSearch(300);
  const query = search.trim();
  const typed = searchInput.trim();
  const settled = typed === query;

  const { data, isFetching, isError } = useQuery({
    queryKey: backofficeKeys.texts.list({ search: query, limit: SEARCH_LIMIT }),
    queryFn: () => getTexts({ search: query, limit: SEARCH_LIMIT }),
    enabled: isAuthenticated && open && typed.length > 0 && query.length > 0,
  });

  const showResults = settled && query.length > 0;
  const texts: BackofficeText[] = showResults ? (data?.results ?? []) : [];
  const totalMatches = showResults ? (data?.count ?? 0) : 0;
  const exactMatch = texts.some((text) => text.name.toLowerCase() === typed.toLowerCase());
  const canCreate = settled && !isFetching && !isError && typed.length > 0 && !exactMatch;

  const close = () => {
    setOpen(false);
    setSearchInput('');
  };

  const choose = (choice: TextChoice) => {
    onChange(choice);
    close();
  };

  return (
    <Popover open={open} onOpenChange={(next) => (next ? setOpen(true) : close())}>
      <PopoverTrigger asChild>
        <Button
          id={id}
          variant="outline"
          // oxlint-disable-next-line jsx-a11y/role-has-required-aria-props
          role="combobox"
          aria-expanded={open}
          className={cn('w-full justify-between font-normal', !value && 'text-muted-foreground')}
        >
          <span className="flex min-w-0 items-center gap-2">
            <span className="truncate">
              {value ? value.name : t('manuscriptsDetail.selectTextPlaceholder')}
            </span>
            {value?.id === null && (
              <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">
                {t('manuscriptsDetail.newTextBadge')}
              </Badge>
            )}
          </span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[340px] p-0" align="start">
        <RemoveScroll as={Slot} enabled={open} allowPinchZoom>
          <Command shouldFilter={false}>
            <CommandInput
              value={searchInput}
              onValueChange={setSearchInput}
              maxLength={200}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && texts.length === 0 && canCreate) {
                  e.preventDefault();
                  choose({ id: null, name: typed });
                }
              }}
              placeholder={t('manuscriptsDetail.searchTextsPlaceholder')}
            />
            <CommandList>
              <CommandEmpty>
                {typed.length === 0
                  ? t('msdesc.refPicker.typeToSearch')
                  : !settled || isFetching
                    ? t('msdesc.refPicker.searching')
                    : isError
                      ? t('manuscriptsDetail.volumeSearchFailed')
                      : t('manuscriptsDetail.noTextsFound')}
              </CommandEmpty>
              {texts.length > 0 && (
                <CommandGroup>
                  {texts.map((text) => (
                    <CommandItem
                      key={text.id}
                      value={String(text.id)}
                      onSelect={() => choose({ id: text.id, name: text.name })}
                    >
                      <Check
                        className={cn(
                          'mr-2 h-4 w-4 shrink-0',
                          value?.id === text.id ? 'opacity-100' : 'opacity-0'
                        )}
                      />
                      <span className="min-w-0 flex-1 truncate">{text.name}</span>
                      {text.date_display && (
                        <span className="ml-2 shrink-0 text-xs text-muted-foreground">
                          {text.date_display}
                        </span>
                      )}
                    </CommandItem>
                  ))}
                </CommandGroup>
              )}
            </CommandList>
          </Command>
        </RemoveScroll>
        <div aria-live="polite">
          {totalMatches > texts.length && (
            <p className="border-t px-3 py-1.5 text-xs text-muted-foreground">
              {t('manuscriptsDetail.volumeSearchMore', {
                shown: texts.length,
                count: totalMatches,
              })}
            </p>
          )}
        </div>
        {canCreate && (
          <div className="border-t p-1">
            <Button
              type="button"
              variant="ghost"
              className="h-8 w-full justify-start px-2 font-normal text-primary"
              onClick={() => choose({ id: null, name: typed })}
            >
              <Plus className="mr-2 h-4 w-4" />
              <span className="truncate">
                {t('manuscriptsDetail.createTextNamed', { name: typed })}
              </span>
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
