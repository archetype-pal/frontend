'use client';

import { Building2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import {
  createRepository,
  deleteRepository,
  getRepositories,
  updateRepository,
} from '@/services/backoffice/manuscripts';
import { backofficeKeys } from '@/lib/backoffice/query-keys';
import type { Repository } from '@/types/backoffice';
import { SimpleCrudPage } from '@/components/backoffice/common/simple-crud-page';
import { PlaceCombobox } from '@/components/backoffice/common/place-combobox';

export default function RepositoriesPage() {
  const t = useTranslations('backoffice');
  return (
    <SimpleCrudPage<Repository>
      queryKey={backofficeKeys.repositories.all()}
      queryFn={() => getRepositories()}
      createFn={(payload) =>
        createRepository({
          name: String(payload.name ?? ''),
          label: String(payload.label ?? ''),
          place: payload.place as number | null,
          url: null,
          type: null,
          attribution: String(payload.attribution ?? ''),
          rights_statement: String(payload.rights_statement ?? ''),
          rights_notes: String(payload.rights_notes ?? ''),
        })
      }
      updateFn={(id, payload) => updateRepository(id, payload as Partial<Repository>)}
      deleteFn={(id) => deleteRepository(id)}
      icon={Building2}
      title={t('repositories.title')}
      description={t('repositories.description')}
      singularLabel={t('repositories.singularLabel')}
      pluralLabel={t('repositories.pluralLabel')}
      searchColumn="name"
      fields={[
        {
          key: 'name',
          label: t('repositories.fieldName'),
          placeholder: t('repositories.fieldNamePlaceholder'),
        },
        {
          key: 'label',
          label: t('repositories.fieldLabel'),
          placeholder: t('repositories.fieldLabelPlaceholder'),
        },
        {
          key: 'place',
          label: t('repositories.fieldPlace'),
          required: false,
          parse: (value) => (value ? Number(value) : null),
          sortValue: (row) => row.place_display ?? '',
          editor: ({ id, value, onChange, row }) => (
            <PlaceCombobox
              id={id}
              aria-label={row ? t('repositories.placeOf', { name: row.name }) : undefined}
              value={value ? Number(value) : null}
              selectedLabel={row?.place_display}
              onChange={(placeId) => onChange(placeId === null ? '' : String(placeId))}
            />
          ),
        },
        {
          key: 'attribution',
          label: t('repositories.fieldAttribution'),
          placeholder: t('repositories.fieldAttributionPlaceholder'),
          required: false,
        },
        {
          key: 'rights_statement',
          label: t('repositories.fieldRightsStatement'),
          placeholder: t('repositories.fieldRightsStatementPlaceholder'),
          required: false,
        },
        {
          key: 'rights_notes',
          label: t('repositories.fieldRightsNotes'),
          placeholder: t('repositories.fieldRightsNotesPlaceholder'),
          required: false,
        },
      ]}
      deleteDescription={t('repositories.deleteDescription')}
      deleteBlockedReason={(row) =>
        row.current_item_count
          ? t('repositories.deleteBlocked', { count: row.current_item_count })
          : null
      }
    />
  );
}
