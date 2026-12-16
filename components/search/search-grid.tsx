import * as React from 'react';
import Link from 'next/link';
import { Pencil, ScanSearch, Trash2 } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { IiifImage } from '@/components/ui/iiif-image';
import { Button } from '@/components/ui/button';
import type {
  ClauseListItem,
  GraphListItem,
  ImageListItem,
  ManuscriptListItem,
} from '@/types/search';
import type { ResultType } from '@/lib/search-types';
import type { TextDisplayMode } from '@/types/annotation-viewer';
import { getIiifImageUrl } from '@/utils/iiif';
import { useIiifThumbnailUrl } from '@/hooks/use-iiif-thumbnail';
import { Highlight } from './highlight';
import { CollectionStar } from '@/components/collection/collection-star';
import { Checkbox } from '@/components/ui/checkbox';
import { OpenLightboxButton } from '@/components/lightbox/open-lightbox-button';
import { clauseTexts } from '@/lib/clause-texts';
import { getClauseDetailUrl, getImageDetailUrl } from '@/lib/media-url';
import { GraphDetailLink } from '@/components/search/graph-detail-link';
import { clauseToGraphCollectionItem } from '@/lib/collection-item';
import { cn } from '@/lib/utils';
import { similarGlyphsHref, similarityPercent } from '@/lib/similar-glyphs';
import type { ThumbnailSize } from '@/components/search/thumbnail-size-control';
import type { BackendGraph } from '@/services/annotations';
import type { ManuscriptCompareSelection } from '@/hooks/search/use-manuscript-compare-selection';

type GridItem = ImageListItem | GraphListItem | ManuscriptListItem | ClauseListItem;

export interface SearchGridProps {
  results?: GridItem[];
  resultType: ResultType;
  highlightKeyword?: string;
  isFetching?: boolean;
  thumbnailSize?: ThumbnailSize;
  annotatingMode?: boolean;
  selectedIds?: Set<number>;
  onToggleSelect?: (id: number, shiftKey: boolean) => void;
  onSelectMany?: (ids: number[]) => void;
  onEditOne?: (id: number) => void;
  onDeleteOne?: (id: number) => void;
  graphOverrides?: Record<number, BackendGraph>;
  /** Only meaningful (and only passed) when `resultType === 'manuscripts'`. */
  manuscriptSelection?: ManuscriptCompareSelection;
  showThumbnails?: boolean;
  /** Which of a clause's texts its card shows; both by default. */
  textDisplay?: TextDisplayMode;
}

// Column counts per thumbnail size. 'medium' preserves the historical grid;
// 'small'/'large' add or remove columns to shrink/grow each cell. Full static
// class strings so Tailwind's JIT can see them.
const GRID_COLUMNS: Record<ThumbnailSize, string> = {
  small: 'grid-cols-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-10',
  medium: 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6',
  large: 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4',
};

// Pixels to ask IIIF for when cropping a region. Fewer columns means a wider
// cell, so the crop has to grow with the card or a larger size just upscales
// the same 300px strip.
const CROP_PIXELS: Record<ThumbnailSize, number> = {
  small: 260,
  medium: 520,
  large: 1040,
};

type GridCard =
  | {
      kind: 'image';
      item: ImageListItem;
      detailUrl: string | null;
      displayText: string;
      formattedDisplayText?: string;
      imageUrl: string | null;
    }
  | {
      kind: 'graph';
      item: GraphListItem;
      detailUrl: string | null;
      displayText: string;
      formattedDisplayText?: string;
      recentlyEdited?: boolean;
    }
  | {
      kind: 'manuscript';
      item: ManuscriptListItem;
      detailUrl: string;
      displayText: string;
      formattedDisplayText?: string;
      imageUrl: string | null;
    }
  | {
      kind: 'clause';
      item: ClauseListItem;
      detailUrl: string | null;
      displayText: string;
      formattedDisplayText?: string;
      texts: CardLabel[];
    };

type MediaGridCardProps = {
  imageUrl: string | null;
  detailUrl?: string | null;
  displayText: string;
  formattedDisplayText?: string;
  highlightKeyword: string;
  graphItem?: GraphListItem;
  annotationCount?: number | null;
  loadingFallback?: string;
  item: ImageListItem | GraphListItem;
  itemType: 'image' | 'graph';
  showThumbnail?: boolean;
  eager?: boolean;
  recentlyEdited?: boolean;
};

const SEARCH_EAGER_THUMBNAIL_COUNT = 6;
const GRID_CARD_ACTION_CLASS =
  'static h-7 w-7 rounded-md border border-border/80 bg-card/95 text-foreground opacity-100 scale-100 shadow-sm backdrop-blur-sm hover:bg-accent hover:text-accent-foreground hover:scale-100';

type CardLabelPart = { plain?: string | null; formatted?: string };

type CardLabel = { text: string; formattedText?: string };

// Joins label segments, mirroring the join on the Meilisearch `_formatted`
// variants so keyword <mark>s survive; when no segment has a formatted
// variant, Highlight falls back to client-side keyword matching instead.
function composeCardLabel(parts: CardLabelPart[]): CardLabel {
  const present = parts.filter((part) => part.plain);
  const hasFormatted = present.some((part) => part.formatted !== undefined);
  return {
    text: present.map((part) => part.plain).join(', '),
    formattedText: hasFormatted
      ? present.map((part) => part.formatted ?? part.plain).join(', ')
      : undefined,
  };
}

export function toGridCard(
  resultType: ResultType,
  item: GridItem,
  graphOverrides?: Record<number, BackendGraph>,
  textDisplay?: TextDisplayMode
): GridCard | null {
  const formatted = (item as { _formatted?: Record<string, string | undefined> })._formatted ?? {};
  if (resultType === 'manuscripts') {
    const ms = item as ManuscriptListItem;
    return {
      kind: 'manuscript',
      item: ms,
      detailUrl: `/manuscripts/${ms.id}`,
      displayText: ms.shelfmark || 'Untitled',
      formattedDisplayText: formatted.shelfmark,
      imageUrl: ms.first_image_iiif
        ? getIiifImageUrl(ms.first_image_iiif, { thumbnail: true })
        : null,
    };
  }
  if (resultType === 'images') {
    const image = item as ImageListItem;
    // Repository abbreviation + shelfmark come pre-composed as display_label;
    // hits indexed before that field existed fall back to the bare shelfmark.
    const label = composeCardLabel([
      image.display_label
        ? { plain: image.display_label, formatted: formatted.display_label }
        : { plain: image.shelfmark, formatted: formatted.shelfmark },
      { plain: image.locus, formatted: formatted.locus },
    ]);
    return {
      kind: 'image',
      item: image,
      detailUrl: getImageDetailUrl(image),
      displayText: label.text || 'Untitled',
      formattedDisplayText: label.formattedText,
      imageUrl: image.image_iiif ? getIiifImageUrl(image.image_iiif, { thumbnail: true }) : null,
    };
  }
  if (resultType === 'graphs') {
    const graph = item as GraphListItem;
    const override = graphOverrides?.[graph.id];
    // Shelfmark/display_label is the identifying label and is never touched by
    // an edit — an allograph/hand/feature change doesn't invalidate its
    // keyword highlight. A just-saved edit is surfaced on the card itself
    // (amber tint + badge, see GraphGridCard/MediaGridCard) instead of
    // altering the label text.
    const label = composeCardLabel([
      graph.display_label
        ? { plain: graph.display_label, formatted: formatted.display_label }
        : { plain: graph.shelfmark, formatted: formatted.shelfmark },
    ]);
    return {
      kind: 'graph',
      item: graph,
      detailUrl: null,
      displayText: label.text || 'Untitled',
      formattedDisplayText: label.formattedText,
      recentlyEdited: Boolean(override),
    };
  }
  if (resultType === 'clauses') {
    const clause = item as ClauseListItem;
    const label = composeCardLabel([
      { plain: clause.clause_type, formatted: formatted.clause_type },
      { plain: clause.shelfmark, formatted: formatted.shelfmark },
      { plain: clause.locus, formatted: formatted.locus },
    ]);
    return {
      kind: 'clause',
      item: clause,
      detailUrl: getClauseDetailUrl(clause),
      displayText: label.text || 'Untitled',
      formattedDisplayText: label.formattedText,
      texts: clauseTexts(clause, textDisplay).map(({ field, text }) => ({
        text,
        formattedText: formatted[field],
      })),
    };
  }
  return null;
}

// Amber is this app's existing "attention/out-of-sync" color (the mixed-
// allograph notice in AnnotationEditDialog, the search-engine reindex-drift
// row tint) — reused here rather than a new color, for "just edited, search
// index not yet caught up." Text-based, not color-only, so the meaning still
// lands for anyone who can't distinguish the tint.
function RecentlyEditedBadge() {
  const t = useTranslations('search');
  return (
    <span
      title={t('recentlyEditedTooltip')}
      className="absolute bottom-1.5 left-1.5 z-20 rounded-full border border-amber-300 bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 shadow-sm dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
    >
      {t('recentlyEditedBadge')}
    </span>
  );
}

const MediaGridCard = React.memo(function MediaGridCard({
  imageUrl,
  detailUrl,
  displayText,
  formattedDisplayText,
  highlightKeyword,
  graphItem,
  annotationCount,
  loadingFallback = 'No Image',
  item,
  itemType,
  showThumbnail = true,
  eager = false,
  recentlyEdited = false,
}: MediaGridCardProps) {
  const renderLink = (children: React.ReactNode, className: string) =>
    graphItem ? (
      <GraphDetailLink graph={graphItem} className={className}>
        {children}
      </GraphDetailLink>
    ) : (
      <Link href={detailUrl ?? '#'} className={className}>
        {children}
      </Link>
    );

  const image = (
    <IiifImage
      src={imageUrl ?? ''}
      alt={displayText}
      fill
      className="object-contain"
      sizes="(max-width: 640px) 50vw, (max-width: 768px) 33vw, (max-width: 1024px) 25vw, (max-width: 1280px) 20vw, 16vw"
      loading={eager ? 'eager' : 'lazy'}
    />
  );

  // Only collectable when there is a renderable region image. A graph with no
  // IIIF source would otherwise be starred into a collection it can never render
  // (mirrors clauseToGraphCollectionItem's null-on-missing-source guard).
  const collectable = itemType !== 'graph' || !!item.image_iiif?.trim();

  // Rendered over the thumbnail when there is one, in the footer when there
  // isn't: hiding thumbnails is a display preference, not a way to give up
  // collecting and lightboxing results.
  const actions = (
    <>
      <OpenLightboxButton
        item={item}
        variant="ghost"
        size="icon"
        className={GRID_CARD_ACTION_CLASS}
      />
      {collectable && (
        <CollectionStar
          itemId={item.id}
          itemType={itemType}
          item={item}
          appearance="surface"
          size={18}
        />
      )}
    </>
  );

  return (
    <div
      className={cn(
        'group relative flex flex-col overflow-hidden rounded-lg border shadow-sm transition-[box-shadow,border-color] duration-200 hover:shadow-md focus-within:border-accent/60',
        recentlyEdited
          ? 'border-amber-300 bg-amber-50/60 hover:border-amber-400 dark:border-amber-800 dark:bg-amber-950/20'
          : 'border-border bg-card hover:border-accent/40'
      )}
    >
      {showThumbnail && (
        <div className="relative aspect-4/3 overflow-hidden bg-muted/30">
          {imageUrl ? (
            <>
              {renderLink(image, 'relative block h-full w-full')}
              <div className="pointer-events-none absolute inset-0 bg-foreground/0 transition-colors duration-200 group-hover:bg-foreground/[0.05]" />
            </>
          ) : (
            renderLink(
              <span className="flex h-full w-full items-center justify-center text-xs text-muted-foreground">
                {loadingFallback}
              </span>,
              'block h-full w-full'
            )
          )}
          {recentlyEdited && <RecentlyEditedBadge />}
          <div className="absolute right-2 top-2 z-30 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
            {actions}
          </div>
        </div>
      )}
      <div
        className={cn(
          'flex items-center gap-2 px-2.5 py-1.5',
          showThumbnail && 'border-t border-border/70'
        )}
      >
        <div className="min-w-0 flex-1">
          {renderLink(
            <span
              title={displayText}
              className="block truncate font-serif text-[13px] font-medium leading-snug text-foreground transition-colors group-hover:text-primary"
            >
              <Highlight
                text={displayText}
                keyword={highlightKeyword}
                formattedText={formattedDisplayText}
              />
            </span>,
            'block'
          )}
          {annotationCount != null && (
            <span className="mt-0.5 block text-[11px] tabular-nums text-muted-foreground">
              {annotationCount.toLocaleString()} annotation{annotationCount === 1 ? '' : 's'}
            </span>
          )}
        </div>
        {!showThumbnail && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
      </div>
    </div>
  );
});

const GraphGridCard = React.memo(function GraphGridCard({
  item,
  displayText,
  formattedDisplayText,
  highlightKeyword,
  showThumbnail = true,
  eager,
  isSelected = false,
  annotatingMode = false,
  onToggleSelect,
  onEdit,
  onDelete,
  recentlyEdited = false,
  thumbnailSize,
}: {
  item: GraphListItem;
  displayText: string;
  formattedDisplayText?: string;
  highlightKeyword: string;
  showThumbnail?: boolean;
  eager: boolean;
  isSelected?: boolean;
  annotatingMode?: boolean;
  onToggleSelect?: (shiftKey: boolean) => void;
  onEdit?: () => void;
  onDelete?: () => void;
  recentlyEdited?: boolean;
  thumbnailSize: ThumbnailSize;
}) {
  const infoUrl = (item.image_iiif || '').trim();
  // An empty info URL makes the hook a no-op. Text-only mode exists to avoid
  // image work, and a bounded crop costs a fetchIiifImageInfo round-trip per
  // distinct image — so don't ask for one nothing will render.
  const imageUrl = useIiifThumbnailUrl(
    showThumbnail ? infoUrl : '',
    item.coordinates,
    CROP_PIXELS[thumbnailSize]
  );
  const t = useTranslations('search');
  const tCommon = useTranslations('common');

  const renderLink = (children: React.ReactNode, className: string) =>
    annotatingMode ? (
      <button
        type="button"
        onClick={(e) => onToggleSelect?.(e.shiftKey)}
        className={className}
        aria-label={isSelected ? t('unselectGraph') : t('selectGraph')}
      >
        {children}
      </button>
    ) : (
      <GraphDetailLink graph={item} className={className}>
        {children}
      </GraphDetailLink>
    );

  const image = (
    <IiifImage
      src={imageUrl ?? ''}
      alt={displayText}
      fill
      className="object-contain"
      sizes="(max-width: 640px) 50vw, (max-width: 768px) 33vw, (max-width: 1024px) 25vw, (max-width: 1280px) 20vw, 16vw"
      loading={eager ? 'eager' : 'lazy'}
    />
  );

  const collectable = !!item.image_iiif?.trim();

  // Rendered over the thumbnail when there is one, in the footer when there
  // isn't (mirrors MediaGridCard): hiding thumbnails is a display preference,
  // not a way to give up collecting and lightboxing results.
  const actions = (
    <>
      {item.has_glyph_vector && !annotatingMode && (
        <Link
          href={similarGlyphsHref(item.id)}
          aria-label={t('lettersLikeThis')}
          title={t('lettersLikeThis')}
          className={cn(GRID_CARD_ACTION_CLASS, 'inline-flex items-center justify-center')}
        >
          <ScanSearch className="h-4 w-4" />
        </Link>
      )}
      <OpenLightboxButton
        item={item}
        variant="ghost"
        size="icon"
        className={GRID_CARD_ACTION_CLASS}
      />
      {collectable && (
        <CollectionStar
          itemId={item.id}
          itemType="graph"
          item={item}
          appearance="surface"
          size={18}
        />
      )}
    </>
  );

  const similarity =
    typeof item._rankingScore === 'number' ? similarityPercent(item._rankingScore) : null;

  const selectToggle = annotatingMode && (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onToggleSelect?.(e.shiftKey);
      }}
      aria-pressed={isSelected}
      aria-label={isSelected ? t('unselectGraph') : t('selectGraph')}
      className={cn(
        'flex h-6 w-6 shrink-0 items-center justify-center rounded-md border text-xs shadow-sm transition',
        showThumbnail && 'absolute left-2 top-2 z-30',
        isSelected
          ? 'border-primary bg-primary text-primary-foreground'
          : 'border-foreground/30 bg-background/95 text-transparent hover:border-primary hover:text-primary group-hover:text-muted-foreground'
      )}
    >
      ✓
    </button>
  );

  return (
    <div
      className={cn(
        'group relative flex flex-col overflow-hidden rounded-lg border shadow-sm transition-[box-shadow,border-color] duration-200 hover:shadow-md focus-within:border-accent/60',
        recentlyEdited
          ? 'border-amber-300 bg-amber-50/60 hover:border-amber-400 dark:border-amber-800 dark:bg-amber-950/20'
          : 'border-border bg-card hover:border-accent/40',
        isSelected && 'ring-2 ring-primary ring-offset-2'
      )}
    >
      {showThumbnail && (
        <div className="relative aspect-4/3 overflow-hidden bg-muted/30">
          {recentlyEdited && <RecentlyEditedBadge />}
          {similarity !== null && (
            <span
              title={t('similarityTitle')}
              className="absolute bottom-1.5 left-1.5 z-20 rounded-full border border-border bg-card/95 px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-foreground shadow-sm"
            >
              {t('similarityBadge', { percent: similarity })}
            </span>
          )}
          {selectToggle}
          {imageUrl ? (
            <>
              {renderLink(image, 'relative block h-full w-full')}
              <div className="pointer-events-none absolute inset-0 bg-foreground/0 transition-colors duration-200 group-hover:bg-foreground/[0.05]" />
            </>
          ) : (
            renderLink(
              <span className="flex h-full w-full items-center justify-center text-xs text-muted-foreground">
                {infoUrl ? '…' : 'No Image'}
              </span>,
              'block h-full w-full'
            )
          )}
          <div className="absolute right-2 top-2 z-30 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
            {actions}
          </div>
        </div>
      )}
      <div className={cn('px-2.5 py-1.5', showThumbnail && 'border-t border-border/70')}>
        <div className="flex items-center gap-2">
          {!showThumbnail && selectToggle}
          <div className="min-w-0 flex-1">
            {renderLink(
              <span
                title={displayText}
                className="block truncate font-serif text-[13px] font-medium leading-snug text-foreground transition-colors group-hover:text-primary"
              >
                <Highlight
                  text={displayText}
                  keyword={highlightKeyword}
                  formattedText={formattedDisplayText}
                />
              </span>,
              'block'
            )}
          </div>
          {!showThumbnail && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
        </div>
        {annotatingMode && onEdit && onDelete && (
          <div className="mt-2 flex gap-1.5 border-t border-border/60 pt-1.5">
            <Button
              size="sm"
              variant="outline"
              className="h-7 flex-1 gap-1 px-2 text-xs"
              onClick={(e) => {
                e.stopPropagation();
                onEdit();
              }}
            >
              <Pencil className="h-3 w-3" />
              {tCommon('edit')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-7 px-2 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
              onClick={(e) => {
                e.stopPropagation();
                onDelete();
              }}
              aria-label={t('deleteGraphLabel', { id: item.id })}
            >
              <Trash2 className="h-3 w-3" />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
});

const ManuscriptGridCard = React.memo(function ManuscriptGridCard({
  item,
  detailUrl,
  imageUrl,
  displayText,
  formattedDisplayText,
  highlightKeyword,
  showThumbnail = true,
  eager,
  selection,
}: {
  item: ManuscriptListItem;
  detailUrl: string;
  imageUrl: string | null;
  displayText: string;
  formattedDisplayText?: string;
  highlightKeyword: string;
  showThumbnail?: boolean;
  eager: boolean;
  selection?: ManuscriptCompareSelection;
}) {
  const t = useTranslations('search');
  const meta = [item.type, item.date].filter(Boolean).join(' · ');
  const isChecked = selection?.isSelected(item.id) ?? false;
  return (
    <div className="group relative flex flex-col overflow-hidden rounded-lg border border-border bg-card shadow-sm transition-[box-shadow,border-color] duration-200 hover:border-accent/40 hover:shadow-md focus-within:border-accent/60">
      {showThumbnail && (
        <div className="relative aspect-4/3 overflow-hidden bg-muted/30">
          {selection && (
            <Checkbox
              checked={isChecked}
              disabled={selection.isDisabled(item.id)}
              // Only stop the click reaching the card; preventDefault() would
              // make Radix skip its own toggle and onCheckedChange never fires.
              onClick={(e) => e.stopPropagation()}
              onCheckedChange={() => selection.toggle(item.id)}
              aria-label={t('compareAction.selectAriaLabel', { label: displayText })}
              className={cn(
                'absolute left-2 top-2 z-20 border-border bg-background/90 shadow-sm transition-opacity duration-200',
                isChecked ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
              )}
            />
          )}
          <Link href={detailUrl} className="relative block h-full w-full">
            {imageUrl ? (
              <IiifImage
                src={imageUrl}
                alt={displayText}
                fill
                className="object-contain"
                sizes="(max-width: 640px) 50vw, (max-width: 768px) 33vw, (max-width: 1024px) 25vw, (max-width: 1280px) 20vw, 16vw"
                loading={eager ? 'eager' : 'lazy'}
              />
            ) : (
              <span className="flex h-full w-full items-center justify-center text-xs text-muted-foreground">
                No Image
              </span>
            )}
          </Link>
          {imageUrl && (
            <div className="pointer-events-none absolute inset-0 bg-foreground/0 transition-colors duration-200 group-hover:bg-foreground/[0.05]" />
          )}
        </div>
      )}
      <div className={cn('px-2.5 py-1.5', showThumbnail && 'border-t border-border/70')}>
        <Link href={detailUrl} className="block">
          <span className="block truncate font-serif text-[13px] font-medium leading-snug text-foreground transition-colors group-hover:text-primary">
            <Highlight
              text={displayText}
              keyword={highlightKeyword}
              formattedText={formattedDisplayText}
            />
          </span>
        </Link>
        <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
          <span className="truncate">{meta || '—'}</span>
          {item.number_of_images > 0 && (
            <span className="shrink-0 tabular-nums">
              {item.number_of_images} img{item.number_of_images !== 1 ? 's' : ''}
            </span>
          )}
        </div>
      </div>
    </div>
  );
});

const ClauseGridCard = React.memo(function ClauseGridCard({
  item,
  detailUrl,
  displayText,
  formattedDisplayText,
  texts,
  highlightKeyword,
  showThumbnail = true,
  eager = false,
  thumbnailSize,
}: {
  item: ClauseListItem;
  detailUrl: string | null;
  displayText: string;
  formattedDisplayText?: string;
  texts: CardLabel[];
  highlightKeyword: string;
  showThumbnail?: boolean;
  eager?: boolean;
  thumbnailSize: ThumbnailSize;
}) {
  const infoUrl = (item.thumbnail_iiif || '').trim();
  // See MediaGridCard: no thumbnail rendered, no IIIF info fetch.
  const imageUrl = useIiifThumbnailUrl(
    showThumbnail ? infoUrl : '',
    item.annotation_coordinates,
    CROP_PIXELS[thumbnailSize]
  );
  const collectionItem = React.useMemo(() => clauseToGraphCollectionItem(item), [item]);
  const meta = [item.date, item.repository_name].filter(Boolean).join(' · ');

  const actions = collectionItem && (
    <>
      <OpenLightboxButton
        item={collectionItem}
        variant="ghost"
        size="icon"
        className={GRID_CARD_ACTION_CLASS}
      />
      <CollectionStar
        itemId={collectionItem.id}
        itemType="graph"
        item={collectionItem}
        appearance="surface"
        size={18}
      />
    </>
  );

  return (
    <div className="group relative flex flex-col overflow-hidden rounded-lg border border-border bg-card shadow-sm transition-[box-shadow,border-color] duration-200 hover:border-accent/40 hover:shadow-md focus-within:border-accent/60">
      {showThumbnail && (
        <div className="relative aspect-4/3 overflow-hidden bg-muted/30">
          {imageUrl ? (
            <Link href={detailUrl ?? '#'} className="relative block h-full w-full">
              <IiifImage
                src={imageUrl}
                alt={displayText}
                fill
                className="object-contain"
                sizes="(max-width: 640px) 50vw, (max-width: 768px) 33vw, (max-width: 1024px) 25vw, (max-width: 1280px) 20vw, 16vw"
                loading={eager ? 'eager' : 'lazy'}
              />
              <div className="pointer-events-none absolute inset-0 bg-foreground/0 transition-colors duration-200 group-hover:bg-foreground/[0.05]" />
            </Link>
          ) : (
            <Link href={detailUrl ?? '#'} className="block h-full w-full">
              <span className="flex h-full w-full items-center justify-center text-xs text-muted-foreground">
                {infoUrl ? '…' : 'No Image'}
              </span>
            </Link>
          )}
          <div className="absolute right-2 top-2 z-30 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
            {actions}
          </div>
        </div>
      )}
      <div
        className={cn(
          'flex flex-1 flex-col px-2.5 py-2',
          showThumbnail && 'border-t border-border/70'
        )}
      >
        <div className="flex items-start gap-2">
          <Link href={detailUrl ?? '#'} className="block min-w-0 flex-1">
            <span
              title={displayText}
              className="block truncate font-serif text-[13px] font-medium leading-snug text-foreground transition-colors group-hover:text-primary"
            >
              <Highlight
                text={displayText}
                keyword={highlightKeyword}
                formattedText={formattedDisplayText}
              />
            </span>
          </Link>
          {!showThumbnail && actions && (
            <div className="flex shrink-0 items-center gap-1">{actions}</div>
          )}
        </div>
        {texts.map(({ text, formattedText }, index) => (
          <p
            key={index}
            className="mt-1 line-clamp-3 font-serif text-xs italic leading-relaxed text-muted-foreground"
          >
            <Highlight text={text} keyword={highlightKeyword} formattedText={formattedText} />
          </p>
        ))}
        {meta && (
          <div className="mt-auto pt-2 text-[11px] text-muted-foreground/80">
            <span className="truncate">{meta}</span>
          </div>
        )}
      </div>
    </div>
  );
});

function SearchGridComponent({
  results = [],
  resultType,
  highlightKeyword = '',
  isFetching = false,
  thumbnailSize = 'medium',
  annotatingMode = false,
  selectedIds,
  onToggleSelect,
  onSelectMany,
  onEditOne,
  onDeleteOne,
  graphOverrides,
  manuscriptSelection,
  showThumbnails = true,
  textDisplay,
}: SearchGridProps) {
  const cards = React.useMemo(
    () =>
      results.map((item) => ({ card: toGridCard(resultType, item, graphOverrides, textDisplay) })),
    [results, resultType, graphOverrides, textDisplay]
  );

  const flatCards = React.useMemo(
    () => cards.map(({ card }) => card).filter((card): card is GridCard => card != null),
    [cards]
  );

  // Range selection anchor for shift-clicks across current page
  const lastSelectedIdRef = React.useRef<number | null>(null);

  const handleThumbSelect = React.useCallback(
    (graphId: number, shiftKey: boolean) => {
      if (shiftKey && lastSelectedIdRef.current != null) {
        const graphIds = flatCards
          .filter((c) => c.kind === 'graph')
          .map((c) => (c.item as GraphListItem).id);
        const from = graphIds.indexOf(lastSelectedIdRef.current);
        const to = graphIds.indexOf(graphId);
        if (from !== -1 && to !== -1) {
          const [lo, hi] = from < to ? [from, to] : [to, from];
          const slice = graphIds.slice(lo, hi + 1);
          if (onSelectMany) {
            onSelectMany(slice);
          } else if (onToggleSelect) {
            for (const id of slice) {
              onToggleSelect(id, false);
            }
          }
          lastSelectedIdRef.current = graphId;
          return;
        }
      }
      onToggleSelect?.(graphId, shiftKey);
      lastSelectedIdRef.current = graphId;
    },
    [flatCards, onSelectMany, onToggleSelect]
  );

  const renderCard = React.useCallback(
    (card: GridCard, index: number) => {
      const eager = index < SEARCH_EAGER_THUMBNAIL_COUNT;

      if (card.kind === 'clause') {
        return (
          <ClauseGridCard
            key={card.item.id}
            item={card.item}
            detailUrl={card.detailUrl}
            displayText={card.displayText}
            formattedDisplayText={card.formattedDisplayText}
            texts={card.texts}
            highlightKeyword={highlightKeyword}
            showThumbnail={showThumbnails}
            eager={eager}
            thumbnailSize={thumbnailSize}
          />
        );
      }

      if (card.kind === 'manuscript') {
        return (
          <ManuscriptGridCard
            key={card.item.id}
            item={card.item}
            selection={manuscriptSelection}
            detailUrl={card.detailUrl}
            imageUrl={card.imageUrl}
            displayText={card.displayText}
            formattedDisplayText={card.formattedDisplayText}
            highlightKeyword={highlightKeyword}
            showThumbnail={showThumbnails}
            eager={eager}
          />
        );
      }

      if (card.kind === 'graph') {
        const isSelected = selectedIds ? selectedIds.has(card.item.id) : false;
        return (
          <GraphGridCard
            key={card.item.id}
            item={card.item}
            displayText={card.displayText}
            formattedDisplayText={card.formattedDisplayText}
            highlightKeyword={highlightKeyword}
            showThumbnail={showThumbnails}
            eager={eager}
            isSelected={isSelected}
            annotatingMode={annotatingMode}
            onToggleSelect={(shiftKey) => handleThumbSelect(card.item.id, shiftKey)}
            onEdit={onEditOne ? () => onEditOne(card.item.id) : undefined}
            onDelete={onDeleteOne ? () => onDeleteOne(card.item.id) : undefined}
            recentlyEdited={card.recentlyEdited}
            thumbnailSize={thumbnailSize}
          />
        );
      }

      return (
        <MediaGridCard
          key={card.item.id}
          imageUrl={card.kind === 'image' ? card.imageUrl : null}
          detailUrl={card.detailUrl}
          displayText={card.displayText}
          formattedDisplayText={card.formattedDisplayText}
          highlightKeyword={highlightKeyword}
          annotationCount={card.kind === 'image' ? card.item.number_of_annotations : null}
          item={card.item}
          itemType={card.kind}
          showThumbnail={showThumbnails}
          eager={eager}
        />
      );
    },
    [
      annotatingMode,
      handleThumbSelect,
      highlightKeyword,
      manuscriptSelection,
      onDeleteOne,
      onEditOne,
      selectedIds,
      showThumbnails,
      thumbnailSize,
    ]
  );

  if (!results.length) {
    return <div className="py-10 text-center text-muted-foreground">No results to display.</div>;
  }

  return (
    <section
      className={`relative grid gap-3 ${GRID_COLUMNS[thumbnailSize]} ${
        isFetching ? 'opacity-60' : ''
      }`}
    >
      {flatCards.map((card, index) => renderCard(card, index))}
    </section>
  );
}

export const SearchGrid = React.memo(SearchGridComponent);
