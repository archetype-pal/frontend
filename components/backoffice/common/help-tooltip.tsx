'use client';

import { HelpCircle } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { helpTexts, type HelpEntry, type HelpFieldKey } from '@/lib/backoffice/help-texts';
import { cn } from '@/lib/utils';

interface HelpTooltipProps {
  /** Dot-notation key into the help-texts dictionary, e.g. "manuscript.hair_type" */
  field: HelpFieldKey;
  /**
   * `default` sits beside a form label and is announced as "Help".
   * `header` is a smaller icon for a table column header: hidden from screen
   * readers, so the header's accessible name (read out with every cell in
   * the column) stays just the header text.
   */
  variant?: 'default' | 'header';
  className?: string;
}

/**
 * Small (?) icon that shows a tooltip with field-level help text.
 *
 * Render it beside a label, never inside one: a button inside a `<label>` is
 * invalid HTML and adds "Help" to the label's accessible name. For form
 * fields, use `FieldLabel`'s `helpField` prop, which does this for you.
 *
 * Usage:
 * ```tsx
 * <th scope="col">
 *   <span className="inline-flex items-center gap-1">
 *     Locus <HelpTooltip field="contents.locus" variant="header" />
 *   </span>
 * </th>
 * ```
 */
export function HelpTooltip({ field, variant = 'default', className }: HelpTooltipProps) {
  const t = useTranslations('backoffice');
  const help: HelpEntry = helpTexts[field];
  const header = variant === 'header';

  return (
    <Tooltip delayDuration={200}>
      <TooltipTrigger asChild>
        <button
          type="button"
          className={cn(
            'inline-flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
            className
          )}
          tabIndex={-1}
          aria-hidden={header ? true : undefined}
        >
          <HelpCircle className={header ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
          {!header && <span className="sr-only">{t('helpTooltip.help')}</span>}
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-xs text-xs leading-relaxed">
        <p>{help.description}</p>
        {help.example && (
          <p className="mt-1.5 text-primary-foreground/85">
            {t('helpTooltip.example')}{' '}
            <code className="rounded bg-primary-foreground/15 px-1 py-0.5 text-primary-foreground">
              {help.example}
            </code>
          </p>
        )}
      </TooltipContent>
    </Tooltip>
  );
}

/**
 * A form label with an optional required asterisk and help tooltip.
 *
 * The tooltip renders beside the `<label>`, not inside it, so the label's
 * accessible name stays exactly its text (plus "(required)").
 *
 * Usage:
 * ```tsx
 * <FieldLabel required helpField="manuscript.hair_type">Hair type</FieldLabel>
 * ```
 */
interface FieldLabelProps {
  children: React.ReactNode;
  /** Show a red asterisk */
  required?: boolean;
  /** Key into help-texts dictionary */
  helpField?: HelpFieldKey;
  htmlFor?: string;
  /** Applied to the wrapper around the label and its help tooltip. */
  className?: string;
}

export function FieldLabel({ children, required, helpField, htmlFor, className }: FieldLabelProps) {
  const t = useTranslations('backoffice');
  return (
    <div className={cn('flex items-center gap-1.5', className)}>
      <label
        htmlFor={htmlFor}
        className="flex items-center gap-1.5 text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
      >
        {children}
        {required && (
          <>
            <span className="text-destructive" aria-hidden="true">
              *
            </span>
            {/* Screen readers need a programmatic signal that the field is
                required — the asterisk alone is aria-hidden, so without this
                announcement assistive tech users had no way to tell a field
                was required from the label. */}
            <span className="sr-only">{t('helpTooltip.required')}</span>
          </>
        )}
      </label>
      {helpField && <HelpTooltip field={helpField} />}
    </div>
  );
}
