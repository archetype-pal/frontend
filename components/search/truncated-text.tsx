'use client';

import * as React from 'react';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

const HOVER_DELAY_MS = 1000;

/** One line of text; when it is cut, hovering shows it in full. */
export function TruncatedText({
  text,
  className,
  children,
}: {
  text: string;
  className?: string;
  children: React.ReactNode;
}) {
  const ref = React.useRef<HTMLSpanElement>(null);
  const [open, setOpen] = React.useState(false);

  return (
    <TooltipProvider delayDuration={HOVER_DELAY_MS}>
      <Tooltip
        open={open}
        onOpenChange={(next) =>
          setOpen(next && !!ref.current && ref.current.scrollWidth > ref.current.clientWidth)
        }
      >
        <TooltipTrigger asChild>
          <span ref={ref} className={cn('block truncate', className)}>
            {children}
          </span>
        </TooltipTrigger>
        <TooltipContent className="max-w-xs leading-relaxed">{text}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
