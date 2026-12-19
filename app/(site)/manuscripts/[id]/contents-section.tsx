'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';

import type { ManuscriptContentsEntry } from '@/types/manuscript';
import { SectionHeading } from './section-heading';

export const CONTENTS_SECTION_ID = 'contents';

interface ContentsSectionProps {
  /** The texts carried by this item-part, in the order the API lists them. */
  entries: ManuscriptContentsEntry[];
}

// Local copy of the viewer's helper: importing it from `manuscript-viewer.tsx`
// would make a cycle, since the viewer imports this file.
function nonEmpty(value: string | null | undefined): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

const HEADER_CELL =
  'whitespace-nowrap pb-2.5 pr-6 text-left align-bottom text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground last:pr-0';
const MUTED_CELL = 'py-3 pr-6 text-sm text-muted-foreground last:pr-0';

/**
 * The public manuscript page's Contents: one row per text on the part, under
 * the same `Locus | Text | Text date | Copy date` headers as the backoffice
 * table (`components/backoffice/manuscripts/item-part-contents-section.tsx`).
 *
 * Locus, Text date and Copy date are shown only when at least one row has a
 * value for them, so a part with no loci recorded keeps no empty gutter. Inside
 * a shown column a row without a value gets an empty cell, which keeps every
 * row aligned with the headers. A text's probable dates and dating notes can
 * run long, so they sit labelled under its name instead of in columns.
 *
 * Renders nothing when the part has no texts: no empty section, no anchor.
 */
export function ContentsSection({ entries }: ContentsSectionProps) {
  const t = useTranslations('manuscript');
  if (entries.length === 0) return null;

  const showLocus = entries.some((entry) => nonEmpty(entry.locus));
  const showTextDate = entries.some((entry) => nonEmpty(entry.text.date));
  const showCopyDate = entries.some((entry) => nonEmpty(entry.copy_date));

  return (
    <section id={CONTENTS_SECTION_ID} className="mt-20 scroll-mt-24">
      <SectionHeading title={t('sections.contents')} />
      <div className="max-w-4xl overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-border">
              {showLocus ? (
                <th scope="col" className={HEADER_CELL}>
                  {t('sections.contentsLocus')}
                </th>
              ) : null}
              <th scope="col" className={HEADER_CELL}>
                {t('sections.contentsText')}
              </th>
              {showTextDate ? (
                <th scope="col" className={HEADER_CELL}>
                  {t('sections.contentsTextDate')}
                </th>
              ) : null}
              {showCopyDate ? (
                <th scope="col" className={HEADER_CELL}>
                  {t('sections.contentsCopyDate')}
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {entries.map((entry) => {
              const probableDates = (entry.text.probable_dates ?? []).filter(nonEmpty);
              return (
                <tr key={entry.id} className="align-top">
                  {showLocus ? (
                    <td className={MUTED_CELL}>{nonEmpty(entry.locus) ? entry.locus : null}</td>
                  ) : null}
                  <td className="py-3 pr-6 font-serif text-foreground last:pr-0">
                    {entry.text.name}
                    {probableDates.length > 0 ? (
                      <span className="mt-0.5 block font-sans text-sm text-muted-foreground">
                        {t('sections.contentsProbableDates', { dates: probableDates.join('; ') })}
                      </span>
                    ) : null}
                    {nonEmpty(entry.text.dating_notes) ? (
                      <span className="mt-0.5 block whitespace-pre-line font-sans text-sm text-muted-foreground">
                        {t('sections.contentsDatingNotes', { notes: entry.text.dating_notes })}
                      </span>
                    ) : null}
                  </td>
                  {showTextDate ? (
                    <td className={MUTED_CELL}>
                      {nonEmpty(entry.text.date) ? entry.text.date : null}
                    </td>
                  ) : null}
                  {showCopyDate ? (
                    <td className={MUTED_CELL}>
                      {nonEmpty(entry.copy_date) ? entry.copy_date : null}
                    </td>
                  ) : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
