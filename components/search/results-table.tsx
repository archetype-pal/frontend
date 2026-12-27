'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';
import { Table, TableHeader, TableRow, TableCell, TableHead } from '@/components/ui/table';
import { IiifImage } from '@/components/ui/iiif-image';
import Link from 'next/link';
import { ArrowUp, ArrowDown, ScanSearch } from 'lucide-react';
import type { ResultType } from '@/lib/search-types';
import type { TextDisplayMode } from '@/types/annotation-viewer';
import type {
  ClauseListItem,
  GraphListItem,
  HandListItem,
  ImageListItem,
  ManuscriptListItem,
  PersonListItem,
  PlaceListItem,
  ResultMap,
  ScribeListItem,
  TextListItem,
} from '@/types/search';
import { coordinatesFromGeoJson, getIiifImageUrl } from '@/utils/iiif';
import { useIiifThumbnail, useIiifThumbnailUrl } from '@/hooks/use-iiif-thumbnail';
import type { ThumbnailSize } from '@/components/search/thumbnail-size-control';
import { useModelLabels } from '@/contexts/model-labels-context';
import type { ModelLabelKey } from '@/lib/model-labels';
import { Highlight, MatchSnippet } from './highlight';
import { CollectionStar } from '@/components/collection/collection-star';
import { Checkbox } from '@/components/ui/checkbox';
import type { ManuscriptCompareSelection } from '@/hooks/search/use-manuscript-compare-selection';
import { clauseToGraphCollectionItem } from '@/lib/collection-item';
import { similarGlyphsHref } from '@/lib/similar-glyphs';
import type { CollectionItem } from '@/lib/collection-storage';
import { clauseTexts } from '@/lib/clause-texts';
import {
  getAnnotatedHitDetailUrl,
  getClauseDetailUrl,
  getImageDetailUrl,
  getGraphDetailUrl,
  withSearchTerm,
} from '@/lib/media-url';
import { SEARCH_RESULT_TYPES } from '@/lib/search-types';
import { resolveColumnLabel } from '@/lib/search-label-helpers';
import { GraphDetailLink } from '@/components/search/graph-detail-link';
import { stripHtmlToPlainText } from '@/lib/sanitize-html';

type Column<T> = {
  /** Stable identifier — used for visibleColumns matching and as fallback display text. */
  header: string;
  /** When set, the display header is resolved from model labels at render time. */
  labelKey?: ModelLabelKey;
  sortKey?: string;
  sortUrl?: string;
  formattedKey?: string;
  accessor: (item: T) => React.ReactNode;
  className?: string;
};

function makeColumn<T>(
  header: string,
  accessor: (item: T) => React.ReactNode,
  sortKey?: string,
  className?: string,
  formattedKey?: string,
  labelKey?: ModelLabelKey
): Column<T> {
  const inferredFormattedKey = sortKey?.replace(/_exact$/, '');
  return {
    header,
    labelKey,
    accessor,
    sortKey,
    className,
    formattedKey: formattedKey ?? inferredFormattedKey,
  };
}

type SearchFormattedFields = Record<string, string | undefined>;

function getFormattedFields(value: unknown): SearchFormattedFields | null {
  if (value == null || typeof value !== 'object') return null;
  const formatted = (value as { _formatted?: unknown })._formatted;
  if (formatted == null || typeof formatted !== 'object') return null;
  return formatted as SearchFormattedFields;
}

const repositoryCityColumn = <T extends { repository_city: string }>(): Column<T> =>
  makeColumn('Repository City', (item) => item.repository_city, 'repository_city_exact');

const repositoryColumn = <T extends { repository_name: string }>(): Column<T> =>
  makeColumn('Repository', (item) => item.repository_name, 'repository_name_exact');

const shelfmarkColumn = <T extends { shelfmark: string }>(): Column<T> =>
  makeColumn(
    'Shelfmark',
    (item) => item.shelfmark,
    'shelfmark_exact',
    undefined,
    undefined,
    'fieldShelfmark'
  );

function handDescriptionPreview(description: string | undefined): string {
  const preview = stripHtmlToPlainText(description ?? '');
  return preview || '—';
}

function ManuscriptDescriptionCell({ manuscript }: { manuscript: ManuscriptListItem }) {
  const description = manuscript.description?.[0];
  if (!description) return '—';
  const formatted: unknown = getFormattedFields(manuscript)?.description;
  const text =
    Array.isArray(formatted) && typeof formatted[0] === 'string' ? formatted[0] : description;
  return (
    <>
      <MatchSnippet formatted={text} />
      {manuscript.description_source && ` (${manuscript.description_source})`}
    </>
  );
}

const documentTypeColumn = <T extends { type: string }>(): Column<T> =>
  makeColumn('Document Type', (item) => item.type, 'type_exact');

const textDateColumn = <T extends { date?: string | null }>(): Column<T> =>
  makeColumn('Text Date', (item) => item.date ?? '—', 'date_min', undefined, 'date');

const textTypeColumn = <T extends { text_type: string | string[] }>(): Column<T> =>
  makeColumn('Text Type', (item) => item.text_type);

const catalogueNumColumn = <T extends { catalogue_numbers: string[] }>(): Column<T> =>
  makeColumn(
    'Cat. Num.',
    (item) => item.catalogue_numbers,
    undefined,
    undefined,
    undefined,
    'catalogueNumber'
  );

function GraphThumbnailCell({ graph }: { graph: GraphListItem }) {
  const infoUrl = (graph.image_iiif || '').trim();
  const t = useTranslations('search');
  const src = useIiifThumbnailUrl(infoUrl, graph.coordinates);

  if (!infoUrl) return <span className="text-xs text-muted-foreground">N/A</span>;
  if (!src) {
    return (
      <div className="relative inline-block w-20 h-20 flex items-center justify-center bg-muted rounded overflow-hidden">
        <span className="text-xs text-muted-foreground">…</span>
      </div>
    );
  }
  return (
    <div className="relative z-[2] inline-block group w-20 h-20 flex items-center justify-center bg-muted rounded overflow-hidden">
      <IiifImage
        src={src}
        alt={`Thumbnail for ${graph.shelfmark}`}
        width={80}
        height={80}
        className="w-full h-full object-contain"
      />
      <div className="absolute inset-0 bg-foreground/0 group-hover:bg-foreground/[0.05] transition-colors duration-200 pointer-events-none z-10" />
      <CollectionStar itemId={graph.id} itemType="graph" item={graph} size={16} />
      {graph.has_glyph_vector && (
        <Link
          href={similarGlyphsHref(graph.id)}
          aria-label={t('lettersLikeThis')}
          title={t('lettersLikeThis')}
          className="absolute bottom-0.5 left-0.5 inline-flex rounded bg-background/90 p-0.5 text-foreground shadow-sm hover:bg-background"
        >
          <ScanSearch className="h-4 w-4" aria-hidden />
        </Link>
      )}
    </div>
  );
}

// Clause/person/place regions are wide, short strips of a manuscript line, so
// the crop width is what decides whether the words are legible. Each t-shirt
// size asks IIIF for that many pixels and caps the rendered box to match.
const PREVIEW_SIZES: Record<ThumbnailSize, { px: number; className: string }> = {
  small: { px: 260, className: 'max-h-24 max-w-[260px]' },
  medium: { px: 520, className: 'max-h-48 max-w-[520px]' },
  large: { px: 1040, className: 'max-h-96 max-w-[1040px]' },
};

function AnnotationInlinePreview({
  thumbnailIiif,
  coordinates,
  alt,
  size,
}: {
  thumbnailIiif: string | null;
  coordinates: string | null;
  alt: string;
  size: ThumbnailSize;
}) {
  const infoUrl = (thumbnailIiif || '').trim();
  const { px, className } = PREVIEW_SIZES[size];
  const { src, failed } = useIiifThumbnail(infoUrl, coordinates, px);

  if (!infoUrl || failed) return null;

  // The crop's shape is known from its coordinates before any request, so the
  // row reserves the preview's final size up front instead of growing once when
  // the crop URL resolves and again when the image arrives.
  const region = coordinatesFromGeoJson(coordinates);
  const aspectRatio =
    region && region.w > 0 && region.h > 0 ? `${region.w} / ${region.h}` : '5 / 2';

  return (
    // An explicit width, like the image's own `width`: the preview sits in a
    // shrink-to-fit inline-block, where a percentage width collapses to 0.
    <div
      className={`${src ? '' : 'bg-muted/30'} ${className}`}
      style={{ aspectRatio, width: px, maxWidth: '100%' }}
    >
      {src && (
        <IiifImage
          src={src}
          alt={alt}
          width={px}
          height={Math.round(px * 0.4)}
          sizes={`(max-width: 768px) 100vw, ${px}px`}
          className="block h-full w-full object-contain"
        />
      )}
    </div>
  );
}

const COLUMNS = {
  manuscripts: [
    repositoryCityColumn<ManuscriptListItem>(),
    repositoryColumn<ManuscriptListItem>(),
    shelfmarkColumn<ManuscriptListItem>(),
    makeColumn('Locus', (m: ManuscriptListItem) => m.locus ?? '—', 'locus_exact'),
    makeColumn(
      'Catalogue Num.',
      (m: ManuscriptListItem) => m.catalogue_numbers,
      'catalogue_numbers_exact',
      undefined,
      undefined,
      'catalogueNumber'
    ),
    makeColumn('Text Date', (m: ManuscriptListItem) => m.date, 'date_min', undefined, 'date'),
    makeColumn('Doc. Type', (m: ManuscriptListItem) => m.type, 'type_exact'),
    {
      header: 'Images',
      accessor: (m) =>
        typeof m.number_of_images === 'number' ? m.number_of_images.toLocaleString() : '—',
      className: 'text-center',
      sortKey: 'number_of_images_exact',
    },
    makeColumn('Format', (m: ManuscriptListItem) => m.format ?? '—', 'format_exact'),
    makeColumn('Display Label', (m: ManuscriptListItem) => m.display_label ?? '—'),
    makeColumn('Description', (m: ManuscriptListItem) => (
      <ManuscriptDescriptionCell manuscript={m} />
    )),
  ],

  images: [
    repositoryCityColumn<ImageListItem>(),
    repositoryColumn<ImageListItem>(),
    shelfmarkColumn<ImageListItem>(),
    makeColumn('Doc. Type', (i: ImageListItem) => i.type, 'type_exact'),
    {
      header: 'Thumbnail',
      accessor: (i) => {
        const infoUrl = (i.image_iiif || '').trim();
        const src = infoUrl ? getIiifImageUrl(infoUrl, { thumbnail: true }) : '';

        if (!src) {
          return <span className="text-xs text-muted-foreground">N/A</span>;
        }

        return (
          <div className="relative z-[2] inline-block group w-20 h-20 flex items-center justify-center bg-muted rounded overflow-hidden">
            <IiifImage
              src={src}
              alt={i.shelfmark || 'Image thumbnail'}
              width={64}
              height={64}
              className="h-full w-auto object-contain"
            />
            <div className="absolute inset-0 bg-foreground/0 group-hover:bg-foreground/[0.05] transition-colors duration-200 pointer-events-none z-10" />
            <CollectionStar itemId={i.id} itemType="image" item={i} size={16} />
          </div>
        );
      },
      className: 'text-center',
    },
    {
      header: 'Annotations',
      accessor: (i) => i.number_of_annotations,
      className: 'text-center',
      sortKey: 'number_of_annotations_exact',
    },
    makeColumn('Date', (i: ImageListItem) => i.date ?? '—', 'date_min', undefined, 'date'),
    makeColumn('Locus', (i: ImageListItem) => i.locus ?? '—'),
    makeColumn('Tags', (i: ImageListItem) => i.tags?.join(', ') ?? '—'),
  ],

  scribes: [
    makeColumn('Scribe Name', (s: ScribeListItem) => s.name, 'name_exact'),
    makeColumn('Date', (s: ScribeListItem) => s.period || '—', 'date_min', undefined, 'period'),
    makeColumn('Scriptorium', (s: ScribeListItem) => s.scriptorium, 'scriptorium_exact'),
  ],

  hands: [
    makeColumn('Hand Title', (h: HandListItem) => h.name, 'name_exact'),
    repositoryCityColumn<HandListItem>(),
    repositoryColumn<HandListItem>(),
    shelfmarkColumn<HandListItem>(),
    makeColumn('Place', (h: HandListItem) => h.place, 'place_exact'),
    makeColumn('Date', (h: HandListItem) => h.date ?? '—', 'date_min', undefined, 'date'),
    {
      header: 'Catalogue Num.',
      labelKey: 'catalogueNumber' as ModelLabelKey,
      accessor: (h) => h.catalogue_numbers,
      sortKey: 'catalogue_numbers_exact',
    },
    makeColumn('Description', (h: HandListItem) => handDescriptionPreview(h.description)),
  ],

  graphs: [
    repositoryCityColumn<GraphListItem>(),
    repositoryColumn<GraphListItem>(),
    shelfmarkColumn<GraphListItem>(),
    // Sorts on the numeric `date_min`; the displayed `date` string
    // ("1230s × early 1240s") only sorts lexicographically. The explicit
    // formattedKey keeps highlighting pointed at `_formatted.date`.
    makeColumn('Document Date', (g: GraphListItem) => g.date ?? '—', 'date_min', undefined, 'date'),
    makeColumn('Allograph', (g: GraphListItem) => g.allograph ?? '—', 'allograph_exact'),
    makeColumn('Character', (g: GraphListItem) => g.character ?? '—', 'character_exact'),
    makeColumn('Hand Name', (g: GraphListItem) => g.hand_name ?? '—', 'hand_name_exact'),
    {
      header: 'Thumbnail',
      accessor: (g) => <GraphThumbnailCell graph={g} />,
      className: 'text-center',
    },
    // Opt-in columns (below the default-visible prefix).
    makeColumn(
      'Hand Date',
      (g: GraphListItem) => g.hand_date ?? '—',
      'hand_date_min',
      undefined,
      'hand_date'
    ),
    makeColumn(
      'Character Type',
      (g: GraphListItem) => g.character_type ?? '—',
      'character_type_exact'
    ),
    makeColumn('Scribe', (g: GraphListItem) => g.scribe ?? '—', 'scribe_exact'),
    makeColumn('Place', (g: GraphListItem) => g.place ?? '—', 'place_exact'),
    makeColumn('Locus', (g: GraphListItem) => g.locus ?? '—', 'locus_exact'),
    makeColumn('Doc. Type', (g: GraphListItem) => g.type ?? '—', 'type_exact'),
  ],

  texts: [
    repositoryCityColumn<TextListItem>(),
    repositoryColumn<TextListItem>(),
    shelfmarkColumn<TextListItem>(),
    makeColumn('Text Type', (t: TextListItem) => t.text_type, 'text_type_exact'),
    makeColumn('MS Date', (t: TextListItem) => t.date ?? '—', 'date_min', undefined, 'date'),
    makeColumn('Locus', (t: TextListItem) => t.locus ?? '—'),
    makeColumn('Status', (t: TextListItem) => t.status ?? '—', 'status_exact'),
    makeColumn('Language', (t: TextListItem) => t.language ?? '—', 'language_exact'),
  ],

  clauses: [
    catalogueNumColumn<ClauseListItem>(),
    documentTypeColumn<ClauseListItem>(),
    repositoryCityColumn<ClauseListItem>(),
    repositoryColumn<ClauseListItem>(),
    shelfmarkColumn<ClauseListItem>(),
    textDateColumn<ClauseListItem>(),
    textTypeColumn<ClauseListItem>(),
    makeColumn('Clause Type', (c: ClauseListItem) => c.clause_type, 'clause_type_exact'),
    makeColumn('Locus', (c: ClauseListItem) => c.locus ?? '—'),
    makeColumn('Status', (c: ClauseListItem) => c.status ?? '—', 'status_exact'),
  ],

  people: [
    catalogueNumColumn<PersonListItem>(),
    documentTypeColumn<PersonListItem>(),
    repositoryCityColumn<PersonListItem>(),
    repositoryColumn<PersonListItem>(),
    shelfmarkColumn<PersonListItem>(),
    textDateColumn<PersonListItem>(),
    textTypeColumn<PersonListItem>(),
    makeColumn('Category', (p: PersonListItem) => p.person_type, 'person_type_exact'),
    makeColumn('Name', (p: PersonListItem) => p.name ?? '—'),
    makeColumn('Locus', (p: PersonListItem) => p.locus ?? '—'),
    makeColumn('Status', (p: PersonListItem) => p.status ?? '—', 'status_exact'),
  ],

  places: [
    catalogueNumColumn<PlaceListItem>(),
    documentTypeColumn<PlaceListItem>(),
    repositoryCityColumn<PlaceListItem>(),
    repositoryColumn<PlaceListItem>(),
    shelfmarkColumn<PlaceListItem>(),
    textDateColumn<PlaceListItem>(),
    textTypeColumn<PlaceListItem>(),
    makeColumn('Place Type', (p: PlaceListItem) => p.place_type, 'place_type_exact'),
    makeColumn('Name', (p: PlaceListItem) => p.name ?? '—'),
    makeColumn('Locus', (p: PlaceListItem) => p.locus ?? '—'),
    makeColumn('Status', (p: PlaceListItem) => p.status ?? '—', 'status_exact'),
  ],
} satisfies { [K in ResultType]: Column<ResultMap[K]>[] };

export const COLUMN_HEADERS_BY_TYPE: Record<ResultType, string[]> = Object.fromEntries(
  SEARCH_RESULT_TYPES.map((type) => [type, COLUMNS[type].map((column) => column.header)])
) as Record<ResultType, string[]>;

export function getColumnSortKey(resultType: ResultType, header: string): string | undefined {
  const columns: readonly { header: string; sortKey?: string }[] = COLUMNS[resultType];
  return columns.find((column) => column.header === header)?.sortKey;
}

/* ---------- sub-row accessors (legacy two-row pattern) ---------- */

/** Each sub-row's text, with the document field its `_formatted` highlight is under. */
type SubRowAccessor<T> = (
  item: T,
  textDisplay?: TextDisplayMode
) => Array<{ field: string; text: string }>;
type PreviewAccessor<T> = (item: T, size: ThumbnailSize) => React.ReactNode;

type ResultTypeDescriptor<K extends ResultType> = {
  columns: Column<ResultMap[K]>[];
  detailUrl: (item: ResultMap[K]) => string | null;
  subRowAccessor?: SubRowAccessor<ResultMap[K]>;
  previewAccessor?: PreviewAccessor<ResultMap[K]>;
  /** The connected graph to collect for this row, if any (clauses → its graph). */
  collectionItemAccessor?: (item: ResultMap[K]) => CollectionItem | null;
};

const RESULT_TYPE_DESCRIPTORS = {
  manuscripts: {
    columns: COLUMNS.manuscripts,
    detailUrl: (item: ManuscriptListItem) => `/manuscripts/${item.id}`,
  },
  images: {
    columns: COLUMNS.images,
    detailUrl: (item: ImageListItem) => getImageDetailUrl(item),
  },
  scribes: {
    columns: COLUMNS.scribes,
    detailUrl: (item: ScribeListItem) => `/scribes/${item.id}`,
  },
  hands: {
    columns: COLUMNS.hands,
    detailUrl: (item: HandListItem) => `/hands/${item.id}`,
  },
  graphs: {
    columns: COLUMNS.graphs,
    detailUrl: (item: GraphListItem) => getGraphDetailUrl(item),
  },
  texts: {
    columns: COLUMNS.texts,
    detailUrl: (item: TextListItem) => getAnnotatedHitDetailUrl(item),
    previewAccessor: (item: TextListItem, size: ThumbnailSize) => (
      <AnnotationInlinePreview
        thumbnailIiif={item.thumbnail_iiif}
        coordinates={item.annotation_coordinates}
        alt={item.shelfmark || 'Text annotation'}
        size={size}
      />
    ),
  },
  clauses: {
    columns: COLUMNS.clauses,
    detailUrl: (item: ClauseListItem) => getClauseDetailUrl(item),
    subRowAccessor: clauseTexts,
    previewAccessor: (item: ClauseListItem, size: ThumbnailSize) => (
      <AnnotationInlinePreview
        thumbnailIiif={item.thumbnail_iiif}
        coordinates={item.annotation_coordinates}
        alt={item.shelfmark || 'Clause annotation'}
        size={size}
      />
    ),
    collectionItemAccessor: (item: ClauseListItem) => clauseToGraphCollectionItem(item),
  },
  people: {
    columns: COLUMNS.people,
    detailUrl: (item: PersonListItem) => getAnnotatedHitDetailUrl(item),
    subRowAccessor: (item: PersonListItem) => [{ field: 'name', text: item.name }],
    previewAccessor: (item: PersonListItem, size: ThumbnailSize) => (
      <AnnotationInlinePreview
        thumbnailIiif={item.thumbnail_iiif}
        coordinates={item.annotation_coordinates}
        alt={item.shelfmark || 'Person annotation'}
        size={size}
      />
    ),
  },
  places: {
    columns: COLUMNS.places,
    detailUrl: (item: PlaceListItem) => getAnnotatedHitDetailUrl(item),
    subRowAccessor: (item: PlaceListItem) => [{ field: 'name', text: item.name }],
    previewAccessor: (item: PlaceListItem, size: ThumbnailSize) => (
      <AnnotationInlinePreview
        thumbnailIiif={item.thumbnail_iiif}
        coordinates={item.annotation_coordinates}
        alt={item.shelfmark || 'Place annotation'}
        size={size}
      />
    ),
  },
} satisfies { [K in ResultType]: ResultTypeDescriptor<K> };

/**
 * Makes a whole result (main row + its preview/snippet rows) clickable by
 * forwarding clicks to the row's primary link (the cell marked `data-row-link`).
 *
 * This replaces the "stretched link" trick (`position: relative` on the `<tr>` +
 * an absolutely-positioned `::after` on the link): Safari ignores `relative` on
 * table rows, so every overlay stretched over the whole table and the last row's
 * captured every click and hover (archetype-pal/frontend#142).
 */
function handleRowGroupClick(event: React.MouseEvent<HTMLElement>) {
  if (event.defaultPrevented || event.button !== 0) return;
  // Real controls (the links themselves, checkbox, collection star) handle their own clicks.
  if ((event.target as Element).closest('a, button, input, label, [role="checkbox"]')) return;
  // Don't hijack a drag-to-select-text gesture.
  if (window.getSelection()?.toString()) return;
  const link = event.currentTarget.querySelector<HTMLElement>(
    '[data-row-link] a, [data-row-link] button'
  );
  if (!link) return;
  if ((event.metaKey || event.ctrlKey) && link instanceof HTMLAnchorElement) {
    window.open(link.href, '_blank', 'noopener');
    return;
  }
  link.click();
}

export function hasTablePreview(resultType: ResultType): boolean {
  return 'previewAccessor' in RESULT_TYPE_DESCRIPTORS[resultType];
}

function getDescriptor<K extends ResultType>(resultType: K): ResultTypeDescriptor<K> {
  return RESULT_TYPE_DESCRIPTORS[resultType] as ResultTypeDescriptor<K>;
}

function ResultsTableComponent<K extends ResultType>({
  resultType,
  results,
  ordering,
  onSort,
  highlightKeyword = '',
  visibleColumns,
  isFetching = false,
  showThumbnails = true,
  manuscriptSelection,
  thumbnailSize = 'medium',
  textDisplay,
}: {
  resultType: K;
  results: ResultMap[K][];
  ordering?: {
    current: string;
    options: Array<{ name: string; text: string; url: string }>;
  };
  onSort?: (opts: { sortKey?: string; sortUrl?: string }) => void;
  highlightKeyword?: string;
  visibleColumns?: string[];
  isFetching?: boolean;
  /** Only meaningful (and only passed) when `resultType === 'manuscripts'`. */
  manuscriptSelection?: ManuscriptCompareSelection;
  showThumbnails?: boolean;
  thumbnailSize?: ThumbnailSize;
  /** Which of a clause's texts its row shows; both by default. */
  textDisplay?: TextDisplayMode;
}) {
  const { getLabel } = useModelLabels();
  const t = useTranslations('search');
  const resolveHeader = React.useCallback(
    (col: Column<ResultMap[K]>) =>
      col.labelKey ? getLabel(col.labelKey) : resolveColumnLabel(resultType, col.header, getLabel),
    [getLabel, resultType]
  );
  const descriptor = React.useMemo(() => getDescriptor(resultType), [resultType]);
  const allCols = descriptor.columns;
  const baseCols = React.useMemo(
    () =>
      visibleColumns
        ? visibleColumns
            .map((h) => allCols.find((c) => c.header === h))
            .filter((c): c is NonNullable<typeof c> => c != null)
        : allCols,
    [allCols, visibleColumns]
  );
  const cols = React.useMemo(
    () =>
      ordering?.options
        ? baseCols.map((col) => {
            if (!col.sortKey) return col;
            // Server emits canonical attribute names (without `_exact`); columns
            // declare their sortKey in the same `_exact` convention used for
            // filters. Strip the suffix when looking up the ordering option.
            const canonicalKey = col.sortKey.replace(/_exact$/, '');
            const asc = ordering.options.find((o) => o.name === canonicalKey);
            const desc = ordering.options.find((o) => o.name === `-${canonicalKey}`);
            const next = ordering.current === canonicalKey ? desc || asc : asc || desc;
            return next ? { ...col, sortUrl: next.url } : col;
          })
        : baseCols,
    [baseCols, ordering]
  );

  const currKey = ordering?.current?.replace(/^-/, '');
  const isDesc = ordering?.current?.startsWith('-') ?? false;

  const { subRowAccessor, previewAccessor, collectionItemAccessor } = descriptor;
  const hasSubRow = !!subRowAccessor;
  const hasSelection = resultType === 'manuscripts' && !!manuscriptSelection;
  const totalColSpan = cols.length + (hasSubRow ? 1 : 0) + (hasSelection ? 1 : 0);
  const rowKeyOf = React.useCallback((row: ResultMap[K], index: number): React.Key => {
    const withId = row as { id?: string | number };
    if (typeof withId.id === 'string' || typeof withId.id === 'number') return withId.id;
    const withShelfmark = row as { shelfmark?: string };
    if (withShelfmark.shelfmark) return `${withShelfmark.shelfmark}-${index}`;
    return index;
  }, []);

  const renderRow = React.useCallback(
    (row: ResultMap[K], ri: number) => {
      const rowUrl = descriptor.detailUrl(row);
      // Text-derived hits open the image viewer; carry the search term as ?q so
      // the transcription panel highlights + scrolls to the matched passage.
      const TEXT_HIT_TYPES = ['texts', 'clauses', 'people', 'places'];
      let rowHref = rowUrl ?? '#';
      if (rowUrl && highlightKeyword.trim() && TEXT_HIT_TYPES.includes(resultType)) {
        const term = highlightKeyword.trim().replace(/^["']|["']$/g, '');
        if (term) {
          rowHref = withSearchTerm(rowUrl, term);
        }
      }
      const preview = previewAccessor ? previewAccessor(row, thumbnailSize) : null;
      const previewCollectionItem = collectionItemAccessor ? collectionItemAccessor(row) : null;
      const rowKey = rowKeyOf(row, ri);
      return (
        <tbody key={rowKey} className="group border-b" onClick={handleRowGroupClick}>
          <TableRow
            className={`cursor-pointer transition-colors group-hover:bg-secondary/80 ${ri % 2 === 0 ? 'bg-secondary/30' : ''}${hasSubRow ? ' border-b-0' : ''}`}
          >
            {hasSelection &&
              manuscriptSelection &&
              (() => {
                const manuscript = row as ManuscriptListItem;
                const label =
                  manuscript.display_label || manuscript.shelfmark || `#${manuscript.id}`;
                return (
                  <TableCell className="w-10 py-1.5">
                    <Checkbox
                      checked={manuscriptSelection.isSelected(manuscript.id)}
                      disabled={manuscriptSelection.isDisabled(manuscript.id)}
                      onCheckedChange={() => manuscriptSelection.toggle(manuscript.id)}
                      aria-label={t('compareAction.selectAriaLabel', { label })}
                      className="relative z-[2]"
                    />
                  </TableCell>
                );
              })()}
            {hasSubRow && (
              <TableCell className="w-16 py-1.5" data-row-link>
                <Link
                  href={rowHref}
                  className="inline-block text-xs text-primary border border-primary/30 rounded px-2 py-0.5 hover:bg-primary/5 transition-colors whitespace-nowrap"
                >
                  View
                </Link>
              </TableCell>
            )}
            {cols.map((col, ci) => {
              // A multi-valued attribute (catalogue numbers, tags) arrives as an array;
              // rendered raw, React concatenates the values with nothing between them.
              const raw = col.accessor(row);
              const cell = Array.isArray(raw) ? raw.join(', ') : raw;
              const isFirst = ci === 0 && !hasSubRow;
              const formattedFields = getFormattedFields(row);
              const formattedText =
                col.formattedKey && formattedFields ? formattedFields[col.formattedKey] : undefined;
              const inner =
                highlightKeyword && (typeof cell === 'string' || typeof cell === 'number') ? (
                  <Highlight
                    text={String(cell)}
                    keyword={highlightKeyword}
                    formattedText={typeof formattedText === 'string' ? formattedText : undefined}
                  />
                ) : (
                  cell
                );

              return (
                <TableCell key={ci} className={col.className} data-row-link={isFirst || undefined}>
                  {isFirst ? (
                    resultType === 'graphs' ? (
                      <GraphDetailLink graph={row as GraphListItem}>{inner}</GraphDetailLink>
                    ) : (
                      <Link href={rowHref}>{inner}</Link>
                    )
                  ) : (
                    inner
                  )}
                </TableCell>
              );
            })}
          </TableRow>
          {['texts', 'clauses', 'people', 'places'].includes(resultType) &&
            highlightKeyword.trim() &&
            (() => {
              const ff = getFormattedFields(row);
              const match = [ff?.content, ff?.translation].find(
                (text) => typeof text === 'string' && text.includes('__hl_start__')
              );
              if (typeof match !== 'string') return null;
              return (
                <TableRow key={`${String(rowKey)}-snippet`}>
                  <TableCell
                    colSpan={totalColSpan}
                    className="border-b bg-muted/20 py-1.5 pl-4 pr-4 text-xs"
                  >
                    <span className="mb-0.5 block text-[10px] font-semibold uppercase text-muted-foreground">
                      Text match
                    </span>
                    <MatchSnippet formatted={match} />
                  </TableCell>
                </TableRow>
              );
            })()}
          {/* The star is this row's only route into a collection, so the row
              survives hiding thumbnails whenever there is something to collect
              — it just shrinks to the star. */}
          {preview && (showThumbnails || previewCollectionItem) && (
            <TableRow className="cursor-pointer group-hover:bg-muted/50 transition-colors">
              <TableCell
                colSpan={totalColSpan}
                className={`py-1.5 ${hasSubRow ? 'pl-20' : 'pl-4'} text-sm text-muted-foreground`}
              >
                {previewCollectionItem ? (
                  // The clause's connected graph can be collected. The star is a
                  // sibling of the link (a button inside an anchor is invalid),
                  // sharing the image's positioning context so it sits over it.
                  <span className="relative inline-block">
                    {showThumbnails && (
                      <Link href={rowHref} className="inline-block">
                        {preview}
                      </Link>
                    )}
                    <CollectionStar
                      itemId={previewCollectionItem.id}
                      itemType="graph"
                      item={previewCollectionItem}
                      size={16}
                      className={showThumbnails ? undefined : 'static'}
                    />
                  </span>
                ) : (
                  <Link href={rowHref} className="inline-block">
                    {preview}
                  </Link>
                )}
              </TableCell>
            </TableRow>
          )}
          {subRowAccessor?.(row, textDisplay).map(({ field, text }) => {
            const formattedText = getFormattedFields(row)?.[field];
            return (
              <TableRow
                key={field}
                className="cursor-pointer group-hover:bg-muted/50 transition-colors"
              >
                <TableCell
                  colSpan={totalColSpan}
                  className="py-1.5 pl-20 text-sm italic text-muted-foreground"
                >
                  <Link href={rowHref}>
                    {highlightKeyword ? (
                      <Highlight
                        text={text}
                        keyword={highlightKeyword}
                        formattedText={
                          typeof formattedText === 'string' ? formattedText : undefined
                        }
                      />
                    ) : (
                      text
                    )}
                  </Link>
                </TableCell>
              </TableRow>
            );
          })}
        </tbody>
      );
    },
    [
      cols,
      collectionItemAccessor,
      descriptor,
      hasSelection,
      hasSubRow,
      highlightKeyword,
      manuscriptSelection,
      previewAccessor,
      resultType,
      rowKeyOf,
      showThumbnails,
      subRowAccessor,
      t,
      textDisplay,
      thumbnailSize,
      totalColSpan,
    ]
  );

  return (
    // The table flows in the document (no internal scroll). `overflow-visible`
    // on both this wrapper and the shared <Table>'s own wrapper lets the sticky
    // header anchor to the window; it sticks just below the site header.
    // On a phone the table would widen the page, and with it push the Filters
    // sheet off the screen, so there it scrolls sideways and its header does not stick.
    <div className="relative overflow-visible [&>div]:overflow-visible max-md:overflow-x-auto max-md:[&_th]:static!">
      <Table>
        {/* `[&_tr]:border-b-0` cancels the primitive's row border so the only
            divider is the th's sticky inset border (single line under the head). */}
        <TableHeader className="[&_tr]:border-b-0 [&_th]:sticky [&_th]:top-[var(--site-header-h,0px)] [&_th]:z-10 [&_th]:bg-secondary [&_th]:text-[11px] [&_th]:font-semibold [&_th]:uppercase [&_th]:tracking-[0.05em] [&_th]:text-muted-foreground [&_th]:shadow-[inset_0_-1px_0_var(--border)]">
          <TableRow>
            {hasSelection && <TableHead className="w-10" />}
            {hasSubRow && <TableHead className="w-16" />}
            {cols.map((col) => {
              const sortable = !!(col.sortKey || col.sortUrl);
              const isSortedColumn = col.sortKey?.replace(/_exact$/, '') === currKey;
              const ariaSort: React.AriaAttributes['aria-sort'] = !sortable
                ? undefined
                : isSortedColumn
                  ? isDesc
                    ? 'descending'
                    : 'ascending'
                  : 'none';
              const label = resolveHeader(col);
              const indicator = (
                <>
                  {isSortedColumn &&
                    (isDesc ? (
                      <ArrowDown className="w-4 h-4 text-muted-foreground" />
                    ) : (
                      <ArrowUp className="w-4 h-4 text-muted-foreground" />
                    ))}
                  {sortable && !isSortedColumn && (
                    <ArrowUp className="w-3 h-3 text-muted-foreground/40" />
                  )}
                </>
              );
              return (
                <TableHead key={col.header} className={col.className} aria-sort={ariaSort}>
                  {sortable ? (
                    <button
                      type="button"
                      onClick={() => onSort?.({ sortKey: col.sortKey, sortUrl: col.sortUrl })}
                      title="Click to sort"
                      className="inline-flex items-center space-x-1 text-left uppercase tracking-[inherit] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
                    >
                      <span>{label}</span>
                      {indicator}
                    </button>
                  ) : (
                    <div className="inline-flex items-center space-x-1">
                      <span>{label}</span>
                    </div>
                  )}
                </TableHead>
              );
            })}
          </TableRow>
        </TableHeader>
        {results.map((row, ri) => renderRow(row, ri))}
      </Table>
      {isFetching && (
        <div className="pointer-events-none absolute inset-0 rounded-lg bg-card/35 animate-pulse" />
      )}
    </div>
  );
}

export const ResultsTable = React.memo(ResultsTableComponent) as typeof ResultsTableComponent;
