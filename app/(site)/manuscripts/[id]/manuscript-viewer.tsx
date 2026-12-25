'use client';

import * as React from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { ArrowUpRight, BookOpen } from 'lucide-react';

import type { Manuscript, ManuscriptImage } from '@/types/manuscript';
import type { HandType } from '@/types/hands';
import { getIiifImageUrl, type IIIFImageUrlOptions } from '@/utils/iiif';
import { useModelLabels } from '@/contexts/model-labels-context';
import { BackofficeLink } from '@/components/common/backoffice-link';
import { ImageTextViewer } from '@/components/text/image-text-viewer';
import { renderPublicMsDescAreas } from '@/lib/msdesc-public';
import { renderPublicDescription } from '@/lib/description-public';
import { LinkedProse } from '@/components/manuscript/linked-prose';
import { Button } from '@/components/ui/button';
import { CopyManifestUrlButton } from '@/components/manuscript/copy-manifest-url-button';
import { CompareToggleButton } from '@/components/compare/compare-toggle-button';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import { cn } from '@/lib/utils';
import { showsOldProbableDate } from '@/lib/probable-dates';
import { ContentsSection, CONTENTS_SECTION_ID } from './contents-section';
import { MsDescSection, MSDESC_SECTION_ID } from './msdesc-section';
import { SectionHeading } from './section-heading';
import { useSiteFeatures } from '@/contexts/site-features-context';
import { isSearchCategoryEnabled } from '@/lib/site-features';

interface ManuscriptViewerProps {
  manuscript: Manuscript;
  images: ManuscriptImage[];
  /** Scribal hands recorded against this item-part; each links to its hand page. */
  hands: HandType[];
  /**
   * The `manuscriptDescriptions` site-feature flag, resolved server-side by the
   * page (`readSiteFeatures`). Required rather than defaulted so a new call
   * site can't forget it and silently publish a disabled section.
   */
  msDescEnabled: boolean;
}

/* ── Helpers ──────────────────────────────────────────────────────────── */

function imageSrc(raw: string | undefined, options: IIIFImageUrlOptions): string {
  if (!raw) return '/placeholder.svg';
  return getIiifImageUrl(raw, options);
}

/** The image's glyph count: the API counts image annotations only. */
function annotationCount(image: ManuscriptImage): number {
  return image.number_of_annotations ?? 0;
}

function textEntry(image: ManuscriptImage, type: string) {
  return image.texts?.find((t) => t.type?.toLowerCase() === type && t.content?.trim());
}

function textOfType(image: ManuscriptImage, type: string): string | undefined {
  return textEntry(image, type)?.content;
}

function nonEmpty(value: string | null | undefined): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/* ── Small presentational pieces ──────────────────────────────────────── */

function Stat({ value, label }: { value: number | string; label: string }) {
  return (
    <div>
      <div className="font-display text-3xl font-semibold leading-none tabular-nums text-primary">
        {value}
      </div>
      <div className="mt-1.5 text-xs uppercase tracking-[0.16em] text-muted-foreground">
        {label}
      </div>
    </div>
  );
}

function DetailRow({ term, children }: { term: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(7rem,9rem)_1fr] gap-x-4 py-3">
      <dt className="hyphens-auto break-words pt-0.5 text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground">
        {term}
      </dt>
      <dd className="font-serif text-foreground">{children}</dd>
    </div>
  );
}

/* ── Plate (image) card ───────────────────────────────────────────────── */

function PlateCard({ image, manuscriptId }: { image: ManuscriptImage; manuscriptId: number }) {
  const t = useTranslations('manuscript.page');
  const count = annotationCount(image);
  const transcribed = Boolean(textOfType(image, 'transcription'));
  return (
    <li>
      <Link
        href={`/manuscripts/${manuscriptId}/images/${image.id}`}
        className="group block focus-visible:outline-none"
      >
        <div className="relative overflow-hidden rounded-md border border-border bg-card p-2 shadow-sm transition-all duration-300 group-hover:-translate-y-1 group-hover:border-accent/60 group-hover:shadow-md group-focus-visible:ring-2 group-focus-visible:ring-ring">
          <div className="relative aspect-square overflow-hidden rounded-sm bg-muted">
            <Image
              src={imageSrc(image.iiif_image, { maxSize: 700 })}
              alt={
                image.locus ? t('locusOfManuscript', { locus: image.locus }) : t('manuscriptImage')
              }
              fill
              sizes="(min-width: 1024px) 24vw, (min-width: 640px) 33vw, 50vw"
              className="object-contain transition-transform duration-500 group-hover:scale-[1.03]"
              unoptimized
            />
          </div>
          {transcribed ? (
            <span className="absolute left-3 top-3 rounded-full bg-primary/90 px-2 py-0.5 text-[0.65rem] font-semibold uppercase tracking-wide text-primary-foreground backdrop-blur">
              {t('transcribed')}
            </span>
          ) : null}
        </div>
        <div className="mt-2.5 flex items-baseline justify-between gap-2 px-0.5">
          <span className="font-serif text-sm capitalize text-foreground transition-colors group-hover:text-primary">
            {image.locus || t('image')}
          </span>
          {count > 0 ? (
            <span className="text-xs tabular-nums text-muted-foreground">
              {t('annotationCount', { count })}
            </span>
          ) : null}
        </div>
      </Link>
    </li>
  );
}

/* ── Main component ───────────────────────────────────────────────────── */

export function ManuscriptViewer({
  manuscript,
  images,
  hands,
  msDescEnabled,
}: ManuscriptViewerProps) {
  const { getLabel, getPluralLabel } = useModelLabels();
  const t = useTranslations('manuscript');
  const tPage = useTranslations('manuscript.page');
  const tNav = useTranslations('nav');
  const locale = useLocale();
  const { config: siteFeatures, isSectionEnabled } = useSiteFeatures();
  const manuscriptsSearchEnabled =
    isSectionEnabled('search') && isSearchCategoryEnabled(siteFeatures, 'manuscripts');
  // The msDesc renderer's label keys (`msdesc.areas.*` / `msdesc.render.*` /
  // `msdesc.vocab.*`) live in the `backoffice` namespace — one vocabulary
  // shared by the authoring form and every render surface (lib/msdesc-vocab.ts).
  const tMsDesc = useTranslations('backoffice');

  // A link to a section can arrive before the section exists, and the browser then stays at
  // the top. A reload keeps the reader's place.
  React.useEffect(() => {
    const section = window.location.hash.slice(1);
    // jsdom has no navigation entries.
    const [visit] = (performance.getEntriesByType?.('navigation') ??
      []) as PerformanceNavigationTiming[];
    if (section && window.scrollY === 0 && visit?.type !== 'reload')
      document.getElementById(section)?.scrollIntoView();
  }, []);

  const { historical_item: historical, current_item: current } = manuscript;
  const title = manuscript.display_label?.trim() || tPage('untitled', { id: manuscript.id });
  const repository = current.repository;

  // Featured plate: prefer the text-bearing leaf, then the most-annotated, then first.
  const featured = React.useMemo(() => {
    return (
      images.find((img) => textOfType(img, 'transcription')) ??
      images.find((img) => annotationCount(img) > 0) ??
      images[0]
    );
  }, [images]);

  // Leaves that carry an edition (transcription and/or translation).
  const editions = React.useMemo(
    () =>
      images
        .map((img) => ({
          image: img,
          transcription: textEntry(img, 'transcription'),
          translation: textEntry(img, 'translation'),
        }))
        .filter((e) => e.transcription || e.translation),
    [images]
  );

  // The languages the editors set on the texts, e.g. "Latin & English".
  const editionLanguages = [
    ...new Set(
      editions.flatMap((e) => [e.transcription?.language, e.translation?.language]).filter(nonEmpty)
    ),
  ].join(' & ');

  // Memoised: a fresh `[]` from the `??` on every render would re-run the
  // description render below for every row.
  const descriptions = React.useMemo(
    () => historical.descriptions ?? [],
    [historical.descriptions]
  );
  const catalogueNumbers = historical.catalogue_numbers ?? [];
  const origins = historical.origins ?? [];
  const probableDates = historical.probable_dates ?? [];
  const contents = manuscript.texts ?? [];
  const totalAnnotations = images.reduce((sum, img) => sum + annotationCount(img), 0);

  // Structured TEI description (roadmap 5.2). The API only ever serves
  // published areas; the helper orders them canonically, sanitizes each one and
  // drops anything that renders empty — so an empty list means "no section".
  //
  // The admin feature flag collapses to the same empty list, which is why one
  // check covers both surfaces: the `<MsDescSection>` below renders nothing on
  // an empty list, and the on-this-page nav only advertises `#msdesc` when the
  // list is non-empty. No markup, and no anchor to a section that isn't there.
  const msdescAreas = React.useMemo(
    () =>
      msDescEnabled ? renderPublicMsDescAreas(manuscript.msdesc_areas, (key) => tMsDesc(key)) : [],
    [msDescEnabled, manuscript.msdesc_areas, tMsDesc]
  );

  // Catalogue descriptions render in either format (docs/tei.md §4.5): legacy
  // HTML, or TEI prose whose entities are links. Memoised for the same reason
  // the msDesc block is — the sanitize pass would otherwise re-run on every
  // render, for every description.
  const renderedDescriptions = React.useMemo(
    () => descriptions.map((desc) => renderPublicDescription(desc.content, (key) => tMsDesc(key))),
    [descriptions, tMsDesc]
  );

  // Section anchors — only advertise the ones that actually render.
  const sections = [
    msdescAreas.length > 0 && { id: MSDESC_SECTION_ID, label: t('sections.msDesc') },
    descriptions.length > 0 && { id: 'description', label: t('sections.legacyDescriptions') },
    editions.length > 0 && { id: 'text', label: t('sections.text') },
    contents.length > 0 && { id: CONTENTS_SECTION_ID, label: t('sections.contents') },
    images.length > 0 && { id: 'images', label: t('sections.images') },
    hands.length > 0 && { id: 'hands', label: t('sections.hands') },
    { id: 'record', label: t('sections.record') },
  ].filter(Boolean) as { id: string; label: string }[];

  return (
    <main className="mx-auto max-w-6xl px-4 pb-24 pt-6 sm:px-6">
      <Breadcrumb className="animate-fade-up">
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink asChild>
              <Link href="/">{tNav('home')}</Link>
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            {manuscriptsSearchEnabled ? (
              <BreadcrumbLink asChild>
                <Link href="/search/manuscripts">{getLabel('appManuscripts')}</Link>
              </BreadcrumbLink>
            ) : (
              <BreadcrumbPage>{getLabel('appManuscripts')}</BreadcrumbPage>
            )}
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>{title}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>

      {/* ── Hero ──────────────────────────────────────────────────────── */}
      <header className="mt-6 grid items-end gap-10 lg:mt-8 lg:grid-cols-[1fr_minmax(0,40%)] lg:gap-14">
        <div className="animate-fade-up">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold uppercase tracking-[0.2em]">
            {nonEmpty(historical.type) ? (
              <span className="text-accent">{historical.type}</span>
            ) : null}
            {nonEmpty(historical.type) && nonEmpty(repository.label) ? (
              <span aria-hidden className="h-1 w-1 rounded-full bg-border" />
            ) : null}
            {nonEmpty(repository.label) ? (
              <span className="text-muted-foreground">{repository.label}</span>
            ) : null}
          </div>

          <h1 className="mt-4 font-display text-5xl font-semibold leading-[0.95] tracking-tight text-foreground sm:text-6xl">
            {title}
          </h1>

          {nonEmpty(historical.date_display) ? (
            <p className="mt-4 font-serif text-xl italic text-primary">{historical.date_display}</p>
          ) : null}

          <p className="mt-2 font-serif text-base text-muted-foreground">
            {repository.name}
            {nonEmpty(repository.place) ? <span>, {repository.place}</span> : null}
          </p>

          <dl className="mt-8 flex flex-wrap gap-x-10 gap-y-5">
            {images.length > 0 ? <Stat value={images.length} label={t('sections.images')} /> : null}
            {totalAnnotations > 0 ? (
              <Stat value={totalAnnotations.toLocaleString(locale)} label={tPage('annotations')} />
            ) : null}
            {catalogueNumbers.length > 0 ? (
              <Stat value={catalogueNumbers.length} label={tPage('references')} />
            ) : null}
          </dl>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            {featured ? (
              <Button asChild size="lg">
                <Link href={`/manuscripts/${manuscript.id}/images/${featured.id}`}>
                  <BookOpen className="mr-2 h-4 w-4" />
                  {tPage('openViewer')}
                </Link>
              </Button>
            ) : null}
            <div className="flex flex-wrap items-center gap-2">
              <CopyManifestUrlButton itemPartId={manuscript.id} />
              <CompareToggleButton
                item={{
                  itemPartId: manuscript.id,
                  displayLabel: title,
                  shelfmark: current.shelfmark ?? undefined,
                  repositoryLabel: repository.label ?? undefined,
                }}
              />
            </div>
            <BackofficeLink
              kind="item-part"
              id={manuscript.id}
              historicalItemId={historical.id}
              className="ml-auto border-l border-border pl-3"
            />
          </div>

          {sections.length > 1 ? (
            <nav
              aria-label={tPage('onThisPage')}
              className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-border pt-5"
            >
              {sections.map((section) => (
                <a
                  key={section.id}
                  href={`#${section.id}`}
                  className="text-sm text-muted-foreground decoration-accent/60 underline-offset-4 transition-colors hover:text-primary hover:underline"
                >
                  {section.label}
                </a>
              ))}
            </nav>
          ) : null}
        </div>

        {featured ? (
          <figure className="animate-fade-up delay-200">
            <Link
              href={`/manuscripts/${manuscript.id}/images/${featured.id}`}
              className="group block focus-visible:outline-none"
              aria-label={
                featured.locus
                  ? tPage('openLocusInViewer', { locus: featured.locus })
                  : tPage('openViewer')
              }
            >
              <div className="relative overflow-hidden rounded-lg border border-border bg-card p-2.5 shadow-sm transition-all duration-300 group-hover:-translate-y-0.5 group-hover:shadow-lg group-focus-visible:ring-2 group-focus-visible:ring-ring">
                <div className="relative aspect-[4/3] overflow-hidden rounded-md bg-muted">
                  <Image
                    src={imageSrc(featured.iiif_image, { maxSize: 1400 })}
                    alt={
                      featured.locus ? tPage('locusOf', { locus: featured.locus, title }) : title
                    }
                    fill
                    sizes="(min-width: 1024px) 40vw, 100vw"
                    className="object-contain transition-transform duration-500 group-hover:scale-[1.02]"
                    unoptimized
                    priority
                  />
                </div>
                <div className="pointer-events-none absolute inset-2.5 flex items-end rounded-md bg-gradient-to-t from-foreground/55 via-transparent to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100">
                  <span className="m-3 inline-flex items-center gap-1.5 rounded-full bg-background/90 px-3 py-1 text-xs font-medium text-foreground backdrop-blur">
                    {tPage('openImage')} <ArrowUpRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </div>
            </Link>
            <figcaption className="mt-3 flex items-baseline justify-between gap-2 px-1 text-sm">
              <span className="font-serif capitalize text-foreground">
                {featured.locus || tPage('image')}
              </span>
              {annotationCount(featured) > 0 ? (
                <span className="text-muted-foreground">
                  {tPage('annotationCount', { count: annotationCount(featured) })}
                </span>
              ) : null}
            </figcaption>
          </figure>
        ) : null}
      </header>

      {/* ── Manuscript description (structured TEI msDesc) ────────────── */}
      <MsDescSection areas={msdescAreas} />

      {/* ── Catalogue descriptions / citations (legacy, non-TEI) ───────── */}
      {descriptions.length > 0 ? (
        <section id="description" className="mt-20 scroll-mt-24">
          <SectionHeading title={t('sections.legacyDescriptions')} />
          <div className="max-w-3xl space-y-10">
            {descriptions.map((desc, index) => (
              <article key={index}>
                {/* Either legacy catalogue HTML or linked TEI prose — the
                    format is discriminated, sanitized and rendered in one
                    place, so this surface never chooses a policy. */}
                <LinkedProse
                  html={renderedDescriptions[index]?.html ?? ''}
                  gloss={renderedDescriptions[index]?.isTei ?? false}
                  className={cn(
                    'font-serif text-lg leading-relaxed text-foreground',
                    '[&_p]:m-0 [&_p+p]:mt-4',
                    '[&_a]:text-primary [&_a]:underline-offset-4 [&_a:hover]:underline',
                    renderedDescriptions[index]?.isTei && 'tei-linked-prose',
                    index === 0 && 'drop-cap'
                  )}
                />
                {nonEmpty(desc.source?.name) ? (
                  <p className="mt-4 text-xs uppercase tracking-[0.16em] text-muted-foreground">
                    {t('sections.sourceAttribution', { source: desc.source.name })}
                  </p>
                ) : null}
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {/* ── Text: facing-page edition ─────────────────────────────────── */}
      {editions.length > 0 ? (
        <section id="text" className="mt-20 scroll-mt-24">
          <SectionHeading title={t('sections.text')} aside={editionLanguages} />
          <div className="space-y-14">
            {editions.map((edition) => {
              const hasBoth = Boolean(edition.transcription && edition.translation);
              return (
                <div key={edition.image.id}>
                  {editions.length > 1 ? (
                    <p className="mb-5 text-xs font-semibold uppercase tracking-[0.18em] text-accent">
                      {edition.image.locus || tPage('leaf')}
                    </p>
                  ) : null}
                  <div className={cn('grid gap-10', hasBoth && 'lg:grid-cols-2 lg:gap-14')}>
                    {edition.transcription ? (
                      <div>
                        <h3 className="mb-4 flex items-baseline gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                          {tPage('transcription')}
                          {nonEmpty(edition.transcription.language) ? (
                            <span className="font-normal normal-case tracking-normal text-muted-foreground/70">
                              {edition.transcription.language}
                            </span>
                          ) : null}
                        </h3>
                        <ImageTextViewer
                          html={edition.transcription.content}
                          className="prose prose-sm max-w-none leading-loose text-foreground [&_p]:my-0"
                        />
                      </div>
                    ) : null}
                    {edition.translation ? (
                      <div className={cn(hasBoth && 'lg:border-l lg:border-border lg:pl-14')}>
                        <h3 className="mb-4 flex items-baseline gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                          {tPage('translation')}
                          {nonEmpty(edition.translation.language) ? (
                            <span className="font-normal normal-case tracking-normal text-muted-foreground/70">
                              {edition.translation.language}
                            </span>
                          ) : null}
                        </h3>
                        <ImageTextViewer
                          html={edition.translation.content}
                          className="prose prose-sm max-w-none leading-loose text-foreground/90 [&_p]:my-0"
                        />
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* ── Contents: the texts on this part ──────────────────────────── */}
      <ContentsSection entries={contents} />

      {/* ── Images: plate gallery ─────────────────────────────────────── */}
      {images.length > 0 ? (
        <section id="images" className="mt-20 scroll-mt-24">
          <SectionHeading
            title={t('sections.images')}
            aside={tPage('plateCount', { count: images.length })}
          />
          <ul className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
            {images.map((image) => (
              <PlateCard key={image.id} image={image} manuscriptId={manuscript.id} />
            ))}
          </ul>
        </section>
      ) : null}

      {/* ── Hands: scribal hands recorded on this manuscript ──────────── */}
      {hands.length > 0 ? (
        <section id="hands" className="mt-20 scroll-mt-24">
          <SectionHeading
            title={t('sections.hands')}
            aside={tPage('handCount', { count: hands.length })}
          />
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {hands.map((hand) => {
              const meta = [hand.date, hand.place].filter(nonEmpty).join(' · ');
              return (
                <li key={hand.id}>
                  <Link
                    href={`/hands/${hand.id}`}
                    className="group flex items-baseline justify-between gap-3 rounded-md border border-border bg-card p-4 transition-all hover:-translate-y-0.5 hover:border-accent/60 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className="min-w-0">
                      <span className="font-serif text-foreground transition-colors group-hover:text-primary">
                        {nonEmpty(hand.name) ? hand.name : tPage('unnamedHand', { id: hand.id })}
                      </span>
                      {nonEmpty(meta) ? (
                        <span className="mt-0.5 block truncate text-xs uppercase tracking-[0.12em] text-muted-foreground">
                          {meta}
                        </span>
                      ) : null}
                    </span>
                    <ArrowUpRight className="h-4 w-4 shrink-0 translate-y-0.5 text-muted-foreground transition-colors group-hover:text-primary" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {/* ── Record: archival metadata ─────────────────────────────────── */}
      <section id="record" className="mt-20 scroll-mt-24">
        <SectionHeading title={tPage('catalogueRecord')} aside={current.shelfmark} />
        <div className="grid gap-x-14 gap-y-10 lg:grid-cols-[1.1fr_0.9fr]">
          <dl className="divide-y divide-border">
            <DetailRow term={tPage('repository')}>
              {nonEmpty(repository.url) ? (
                <Link
                  href={repository.url}
                  className="text-primary underline-offset-4 hover:underline"
                >
                  {repository.name}
                </Link>
              ) : (
                repository.name
              )}
            </DetailRow>
            {nonEmpty(repository.place) ? (
              <DetailRow term={tPage('location')}>{repository.place}</DetailRow>
            ) : null}
            {nonEmpty(current.shelfmark) ? (
              <DetailRow term={getLabel('fieldShelfmark')}>{current.shelfmark}</DetailRow>
            ) : null}
            {nonEmpty(historical.type) ? (
              <DetailRow term={tPage('type')}>{historical.type}</DetailRow>
            ) : null}
            {nonEmpty(historical.date_display) ? (
              <DetailRow term={tPage('date')}>{historical.date_display}</DetailRow>
            ) : null}
            {nonEmpty(historical.format) ? (
              <DetailRow term={tPage('format')}>{historical.format}</DetailRow>
            ) : null}
            {probableDates.length > 0 ? (
              <DetailRow term={t('probableDates')}>{probableDates.join('; ')}</DetailRow>
            ) : null}
            {showsOldProbableDate(historical.probable_text_date, probableDates) ? (
              <DetailRow term={t('probableDate')}>{historical.probable_text_date}</DetailRow>
            ) : null}
            {nonEmpty(historical.dating_notes) ? (
              <DetailRow term={tPage('datingNotes')}>{historical.dating_notes}</DetailRow>
            ) : null}
            {origins.length > 0 ? (
              <DetailRow term={t('origin')}>
                {origins
                  .map((origin) => (origin.dubitable ? `${origin.place} (?)` : origin.place))
                  .join(', ')}
              </DetailRow>
            ) : null}
          </dl>

          {catalogueNumbers.length > 0 ? (
            <div>
              <h3 className="mb-5 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                {getPluralLabel('catalogueNumber')}
              </h3>
              <ul className="divide-y divide-border">
                {catalogueNumbers.map((cat, index) => {
                  const body = (
                    <>
                      {nonEmpty(cat.catalogue?.name) ? (
                        <span className="mt-0.5 block text-xs uppercase tracking-[0.12em] text-muted-foreground">
                          {cat.catalogue.name}
                        </span>
                      ) : null}
                      <span className="font-serif text-foreground">{cat.number}</span>
                    </>
                  );
                  return (
                    <li key={index} className="py-3 first:pt-0">
                      {nonEmpty(cat.url) ? (
                        <Link
                          href={cat.url}
                          className="group flex items-baseline justify-between gap-3"
                        >
                          <span className="transition-colors group-hover:text-primary">{body}</span>
                          <ArrowUpRight className="h-4 w-4 shrink-0 translate-y-0.5 text-muted-foreground transition-colors group-hover:text-primary" />
                        </Link>
                      ) : (
                        <div>{body}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
        </div>
      </section>
    </main>
  );
}
