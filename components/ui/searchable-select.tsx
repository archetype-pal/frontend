'use client';

import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { Check, ChevronsUpDown } from 'lucide-react';
import { RemoveScroll } from 'react-remove-scroll';

import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { rankSearchableOptions, type SearchableOption } from '@/lib/searchable-option-ranking';
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';

interface SearchableSelectProps {
  id?: string;
  options: SearchableOption[];
  value: string | null;
  onValueChange: (value: string | null) => void;
  placeholder: string;
  searchPlaceholder?: string;
  emptyText?: string;
  clearLabel?: string;
  disabled?: boolean;
  triggerClassName?: string;
  contentClassName?: string;
  onOptionHover?: (value: string | null) => void;
  /** Takes focus when an option is picked, instead of the trigger. Clearing doesn't count. */
  focusAfterPickRef?: React.RefObject<HTMLElement | null>;
}

export type SearchableSelectHandle = {
  open: () => void;
};

export const SearchableSelect = React.forwardRef<SearchableSelectHandle, SearchableSelectProps>(
  function SearchableSelect(
    {
      id,
      options,
      value,
      onValueChange,
      placeholder,
      searchPlaceholder = 'Search...',
      emptyText = 'No results found.',
      clearLabel = 'Clear selection',
      disabled = false,
      triggerClassName,
      contentClassName,
      onOptionHover,
      focusAfterPickRef,
    },
    ref
  ) {
    const [open, setOpen] = React.useState(false);
    const [search, setSearch] = React.useState('');
    const inputRef = React.useRef<HTMLInputElement | null>(null);

    const selected = options.find((option) => option.value === value) ?? null;
    const hasSearch = search.trim().length > 0;
    const rankedOptions = React.useMemo(
      () => rankSearchableOptions(options, search),
      [options, search]
    );

    const resetTransientState = React.useCallback(() => {
      setSearch('');
      onOptionHover?.(null);
    }, [onOptionHover]);

    const selectAndClose = React.useCallback(
      (nextValue: string | null) => {
        // Until its closing animation ends the list still gets keys: a quick second Enter
        // would pick its first entry, the clear one.
        if (!open) return;
        onValueChange(nextValue);
        resetTransientState();
        setOpen(false);
        // Now rather than in onCloseAutoFocus, so that a second Enter already lands there.
        if (nextValue !== null) focusAfterPickRef?.current?.focus();
      },
      [open, onValueChange, resetTransientState, focusAfterPickRef]
    );

    const openAndFocus = React.useCallback(() => {
      if (disabled) return;

      setOpen(true);
      window.setTimeout(() => {
        inputRef.current?.focus();
      }, 0);
    }, [disabled]);

    React.useImperativeHandle(
      ref,
      () => ({
        open: openAndFocus,
      }),
      [openAndFocus]
    );

    return (
      <Popover
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen);
          if (!nextOpen) {
            resetTransientState();
          }
        }}
      >
        <PopoverTrigger asChild>
          <Button
            id={id}
            type="button"
            variant="outline"
            // Radix's PopoverTrigger sets aria-controls while the list is open.
            // oxlint-disable-next-line jsx-a11y/role-has-required-aria-props
            role="combobox"
            aria-expanded={open}
            disabled={disabled}
            className={`w-full justify-between font-normal ${triggerClassName ?? ''}`}
          >
            <span className="truncate">{selected?.label ?? placeholder}</span>
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>

        <PopoverContent align="start" className={`w-[320px] p-0 ${contentClassName ?? ''}`}>
          {/* PopoverContent renders through its own Portal, outside a parent
              Dialog/Sheet's DOM subtree — Radix's Dialog locks background
              scroll via react-remove-scroll and only exempts its own content
              ref, so without this the mouse wheel can't scroll this list
              (dragging the scrollbar thumb still works, since that's a
              mousedown/mousemove interaction the lock never touches). This
              claims the top of react-remove-scroll's shared lock stack while
              open, the same way Radix's own Select avoids the same issue. */}
          <RemoveScroll as={Slot} enabled={open} allowPinchZoom>
            <Command shouldFilter={false}>
              <CommandInput
                ref={inputRef}
                value={search}
                onValueChange={setSearch}
                placeholder={searchPlaceholder}
              />
              <CommandList>
                <CommandGroup>
                  {!hasSearch ? (
                    <CommandItem
                      value="__clear__"
                      onSelect={() => {
                        selectAndClose(null);
                      }}
                      onMouseEnter={() => onOptionHover?.(null)}
                      onFocus={() => onOptionHover?.(null)}
                    >
                      <Check
                        className={`mr-2 h-4 w-4 ${value == null ? 'opacity-100' : 'opacity-0'}`}
                      />
                      <span className="text-muted-foreground">{clearLabel}</span>
                    </CommandItem>
                  ) : null}

                  {rankedOptions.length === 0 ? (
                    <div className="py-6 text-center text-sm">{emptyText}</div>
                  ) : null}

                  {rankedOptions.map((option) => (
                    <CommandItem
                      key={option.value}
                      value={option.value}
                      onSelect={() => {
                        selectAndClose(option.value);
                      }}
                      onMouseEnter={() => onOptionHover?.(option.value)}
                      onFocus={() => onOptionHover?.(option.value)}
                    >
                      <Check
                        className={`mr-2 h-4 w-4 ${value === option.value ? 'opacity-100' : 'opacity-0'}`}
                      />
                      <span>{option.label}</span>
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </RemoveScroll>
        </PopoverContent>
      </Popover>
    );
  }
);
SearchableSelect.displayName = 'SearchableSelect';
