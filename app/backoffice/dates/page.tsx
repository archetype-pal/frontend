'use client';

import { CalendarDays } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { BackofficeDate } from '@/types/backoffice';
import { createDate, deleteDate, getDates, updateDate } from '@/services/backoffice/manuscripts';
import { backofficeKeys } from '@/lib/backoffice/query-keys';
import { SimpleCrudPage } from '@/components/backoffice/common/simple-crud-page';
import { useModelLabels } from '@/contexts/model-labels-context';

// Anything but a whole number goes to the API as typed, which refuses it: an emptied cell must not
// become the year 0, which means "no year".
const parseYear = (value: string) => (/^-?\d+$/.test(value.trim()) ? Number(value) : value);

export default function DatesPage() {
  const t = useTranslations('backoffice');
  const { getLabel, getPluralLabel } = useModelLabels();
  const dateLabel = getLabel('date');
  const dateLabelPlural = getPluralLabel('date');
  const historicalItemPlural = getPluralLabel('historicalItem');
  const dateMinWeightLabel = getLabel('fieldDateMinWeight');
  const dateMaxWeightLabel = getLabel('fieldDateMaxWeight');

  return (
    <SimpleCrudPage<BackofficeDate>
      queryKey={backofficeKeys.dates.all()}
      queryFn={() => getDates()}
      createFn={(payload) =>
        createDate({
          date: String(payload.date ?? ''),
          min_weight: payload.min_weight as number,
          max_weight: payload.max_weight as number,
        })
      }
      updateFn={(id, payload) => updateDate(id, payload as Partial<BackofficeDate>)}
      deleteFn={(id) => deleteDate(id)}
      icon={CalendarDays}
      title={dateLabelPlural}
      description={t('dates.description', {
        dateLabel: dateLabel.toLowerCase(),
        historicalItemPlural: historicalItemPlural.toLowerCase(),
      })}
      singularLabel={dateLabel}
      pluralLabel={dateLabelPlural}
      searchColumn="date"
      fields={[
        {
          key: 'date',
          label: t('dates.fieldDateString', { dateLabel }),
          placeholder: t('dates.fieldDatePlaceholder'),
        },
        {
          key: 'min_weight',
          label: dateMinWeightLabel,
          inputType: 'number',
          placeholder: t('dates.fieldYearPlaceholder'),
          parse: parseYear,
          tableSize: 100,
        },
        {
          key: 'max_weight',
          label: dateMaxWeightLabel,
          inputType: 'number',
          placeholder: t('dates.fieldYearPlaceholder'),
          parse: parseYear,
          tableSize: 100,
        },
      ]}
      deleteDescription={t('dates.deleteDescription', {
        historicalItemPlural: historicalItemPlural.toLowerCase(),
        dateLabel: dateLabel.toLowerCase(),
      })}
    />
  );
}
