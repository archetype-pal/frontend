'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

const HINTS = {
  repositories: { href: '/backoffice/repositories', message: 'emptyPicker.repositories' },
  scribes: { href: '/backoffice/scribes', message: 'emptyPicker.scribes' },
} as const;

/** Under a picker that has nothing to offer yet: where to add the first record. */
export function EmptyPickerHint({ kind }: { kind: keyof typeof HINTS }) {
  const t = useTranslations('backoffice');
  const { href, message } = HINTS[kind];
  return (
    <p className="text-xs text-muted-foreground">
      {t.rich(message, {
        link: (chunks) => (
          <Link href={href} className="text-primary underline">
            {chunks}
          </Link>
        ),
      })}
    </p>
  );
}
