'use client';

import * as React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ChevronLeft, ChevronRight, LayoutGrid } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { getIiifImageUrl } from '@/utils/iiif';
import type { ManuscriptImage } from '@/types/manuscript-image';

export type PagerImage = Pick<ManuscriptImage, 'id' | 'locus' | 'iiif_image'>;

interface ImagePagerProps {
  manuscriptId: string;
  imageId: string;
  images: PagerImage[];
}

type PagerControl = 'previous' | 'next' | 'all';

// Opening another image remounts the whole header, which would drop keyboard
// focus; the new pager gives it back to the control that was used.
let usedControl: PagerControl | null = null;

/** Previous / next through a manuscript's images, and a dialog of all of them. */
export function ImagePager({ manuscriptId, imageId, images }: ImagePagerProps) {
  const t = useTranslations('manuscript.pager');
  const pathname = usePathname();
  const [open, setOpen] = React.useState(false);
  const controls = React.useRef<Partial<Record<PagerControl, HTMLElement | null>>>({});

  React.useEffect(() => {
    if (!usedControl) return;
    // A step that reached either end left its button disabled.
    (controls.current[usedControl] ?? controls.current.all)?.focus({ preventScroll: true });
    usedControl = null;
  }, [imageId]);

  const index = images.findIndex((img) => String(img.id) === imageId);
  if (index < 0) return null;

  // Stepping keeps the open tab (Annotations, Image Copyright).
  const base = `/manuscripts/${manuscriptId}/images/${imageId}`;
  const tab = pathname.startsWith(base) ? pathname.slice(base.length) : '';
  const hrefFor = (img: PagerImage) => `/manuscripts/${manuscriptId}/images/${img.id}${tab}`;
  const previous = images[index - 1];
  const next = images[index + 1];

  return (
    <div className="flex shrink-0 items-center gap-1">
      <StepButton
        href={previous && hrefFor(previous)}
        label={t('previous')}
        linkRef={(el) => {
          controls.current.previous = el;
        }}
        onNavigate={() => {
          usedControl = 'previous';
        }}
      >
        <ChevronLeft className="h-4 w-4" />
      </StepButton>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <Button
            ref={(el) => {
              controls.current.all = el;
            }}
            variant="ghost"
            size="sm"
            className="gap-2 tabular-nums"
            aria-label={t('showAll', { current: index + 1, total: images.length })}
            data-testid="image-pager-all"
          >
            <LayoutGrid className="h-4 w-4 text-muted-foreground" />
            {/* A fixed width, so the Previous button never shifts as the count grows a digit. */}
            <span
              className="text-center"
              style={{ minWidth: `${String(images.length).length * 2 + 3}ch` }}
            >
              {t('position', { current: index + 1, total: images.length })}
            </span>
          </Button>
        </DialogTrigger>
        <DialogContent className="max-w-5xl">
          <DialogHeader>
            <DialogTitle>{t('dialogTitle')}</DialogTitle>
            <DialogDescription>
              {t('dialogDescription', { total: images.length })}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="max-h-[70vh] overflow-y-auto pb-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {images.map((img, i) => {
                const current = i === index;
                return (
                  <Link
                    key={img.id}
                    href={hrefFor(img)}
                    onClick={() => setOpen(false)}
                    onNavigate={() => {
                      if (!current) usedControl = 'all';
                    }}
                    aria-current={current ? 'page' : undefined}
                    className={cn(
                      'group flex flex-col gap-2 rounded-md border bg-card p-2 transition hover:border-primary',
                      current && 'border-accent ring-1 ring-accent'
                    )}
                  >
                    <div className="aspect-[3/4] overflow-hidden rounded bg-muted">
                      {/* oxlint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={getIiifImageUrl(img.iiif_image, { thumbnail: true })}
                        alt=""
                        className="h-full w-full object-contain"
                        loading="lazy"
                      />
                    </div>
                    <div className="text-center text-sm font-medium capitalize group-hover:text-primary">
                      <span className="mr-1 tabular-nums text-muted-foreground">{i + 1}.</span>
                      {img.locus || t('untitled', { id: img.id })}
                    </div>
                  </Link>
                );
              })}
            </div>
          </DialogBody>
        </DialogContent>
      </Dialog>

      <StepButton
        href={next && hrefFor(next)}
        label={t('next')}
        linkRef={(el) => {
          controls.current.next = el;
        }}
        onNavigate={() => {
          usedControl = 'next';
        }}
      >
        <ChevronRight className="h-4 w-4" />
      </StepButton>
    </div>
  );
}

function StepButton({
  href,
  label,
  linkRef,
  onNavigate,
  children,
}: {
  href?: string;
  label: string;
  linkRef: React.Ref<HTMLAnchorElement>;
  onNavigate: () => void;
  children: React.ReactNode;
}) {
  if (!href) {
    return (
      <Button variant="ghost" size="icon" disabled aria-label={label}>
        {children}
      </Button>
    );
  }
  return (
    <Button variant="ghost" size="icon" asChild>
      <Link ref={linkRef} href={href} aria-label={label} title={label} onNavigate={onNavigate}>
        {children}
      </Link>
    </Button>
  );
}
