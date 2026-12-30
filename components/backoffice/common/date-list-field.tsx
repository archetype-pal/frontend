'use client';

import { useRef } from 'react';
import { useTranslations } from 'next-intl';
import { X } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { DateCombobox } from '@/components/backoffice/common/date-combobox';
import type { BackofficeDate } from '@/types/backoffice';

interface DateListFieldProps {
  id: string;
  value: number[];
  dates: BackofficeDate[] | undefined;
  onChange: (value: number[]) => void;
  attributed?: number | null;
}

export function DateListField({ id, value, dates, onChange, attributed }: DateListFieldProps) {
  const t = useTranslations('backoffice.datingFields');
  const labels = new Map((dates ?? []).map((date) => [date.id, date.date]));
  const removeButtons = useRef(new Map<number, HTMLButtonElement>());

  const remove = (dateId: number) => {
    const index = value.indexOf(dateId);
    const neighbour = value[index + 1] ?? value[index - 1];
    const target =
      neighbour === undefined ? document.getElementById(id) : removeButtons.current.get(neighbour);
    target?.focus();
    onChange(value.filter((other) => other !== dateId));
  };

  return (
    <div className="space-y-2">
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {value.map((dateId) => {
            const label = labels.get(dateId) ?? `#${dateId}`;
            return (
              <li key={dateId}>
                <Badge variant="secondary" className="gap-1 pr-1 font-normal">
                  {label}
                  <button
                    ref={(node) => {
                      if (node) {
                        removeButtons.current.set(dateId, node);
                      } else {
                        removeButtons.current.delete(dateId);
                      }
                    }}
                    type="button"
                    aria-label={t('remove', { date: label })}
                    onClick={() => remove(dateId)}
                    className="rounded-sm p-0.5 hover:bg-muted-foreground/20 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </Badge>
              </li>
            );
          })}
        </ul>
      )}
      <DateCombobox
        id={id}
        value={null}
        exclude={attributed == null ? value : [...value, attributed]}
        placeholder={t('add')}
        onChange={(dateId) => {
          if (dateId !== null) onChange([...value, dateId]);
        }}
      />
    </div>
  );
}
