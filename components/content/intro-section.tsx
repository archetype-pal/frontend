'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { cn } from '@/lib/utils';
import Link from 'next/link';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { ChevronRight, ChevronLeft, Search, BookOpen } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { fetchCarouselItems, getCarouselImageUrl } from '@/utils/api';
import { sanitizeHtml, stripHtml } from '@/lib/sanitize-html';
import { useSiteFeatures } from '@/contexts/site-features-context';
import { useModelLabels } from '@/contexts/model-labels-context';
import { safeLinkHref } from '@/lib/model-labels';
import { searchHref } from '@/lib/search-routing';

/** Carousel items linking to the bare `/about` (which has no page of its own)
 *  go to the configured "About the project" page instead, or nowhere when
 *  none is set. */
function normalizeCarouselLink(
  url: string | null | undefined,
  aboutHref: string | null
): string | null {
  if (!url) return null;
  return url === '/about' || url === '/about/' ? aboutHref : url;
}

/** The site's own colour, darkened to give the white text over it more contrast. */
function shade(colour: number, opacity: number): string {
  return `color-mix(in srgb, color-mix(in srgb, var(--primary) ${colour}%, black) ${opacity}%, transparent)`;
}

export default function IntroSection() {
  const t = useTranslations('content');
  const { getLabel } = useModelLabels();
  const aboutHref = safeLinkHref(getLabel('homeAboutUrl'));
  const contextHref = safeLinkHref(getLabel('homeContextUrl'));
  const heroEyebrow = getLabel('homeHeroEyebrow');
  const heroTitle = getLabel('homeHeroTitle');
  const heroTitleEmphasis = getLabel('homeHeroTitleEmphasis');
  const heroSubtitle = getLabel('homeHeroSubtitle');
  const { enabledCategories, isSectionEnabled } = useSiteFeatures();
  const defaultSearchType = enabledCategories[0] ?? null;
  const defaultSearchHref = defaultSearchType ? searchHref(defaultSearchType) : '/not-found';
  const searchAvailable = isSectionEnabled('search') && defaultSearchType !== null;
  const [currentImage, setCurrentImage] = useState(0);
  const {
    data: carouselItems = [],
    isLoading,
    isError,
  } = useQuery({
    queryKey: ['carousel-items'],
    queryFn: fetchCarouselItems,
    staleTime: 60_000,
  });
  const intervalRef = useRef<ReturnType<typeof setInterval>>(null);

  const startAutoplay = useCallback(() => {
    if (intervalRef.current) clearInterval(intervalRef.current);
    intervalRef.current = setInterval(() => {
      setCurrentImage((prev) => (carouselItems.length > 0 ? (prev + 1) % carouselItems.length : 0));
    }, 6000);
  }, [carouselItems.length]);

  useEffect(() => {
    if (carouselItems.length > 1) {
      startAutoplay();
      return () => {
        if (intervalRef.current) clearInterval(intervalRef.current);
      };
    }
  }, [carouselItems.length, startAutoplay]);

  const goToSlide = (index: number) => {
    setCurrentImage(index);
    startAutoplay();
  };

  const nextSlide = () => {
    if (carouselItems.length === 0) return;
    goToSlide((currentImage + 1) % carouselItems.length);
  };

  const prevSlide = () => {
    if (carouselItems.length === 0) return;
    goToSlide((currentImage - 1 + carouselItems.length) % carouselItems.length);
  };

  const hasImages = !isError && carouselItems.length > 0;
  const currentItem = hasImages ? carouselItems[currentImage] : null;
  const currentItemUrl = normalizeCarouselLink(currentItem?.url, aboutHref);
  const exploreCards = [
    searchAvailable &&
      enabledCategories.includes('manuscripts') && {
        title: getLabel('homeCardManuscriptsTitle'),
        desc: getLabel('homeCardManuscriptsDesc'),
        href: searchHref('manuscripts'),
        delay: 'delay-100',
        accent: 'var(--primary)',
      },
    searchAvailable &&
      enabledCategories.includes('hands') && {
        title: getLabel('homeCardHandsTitle'),
        desc: getLabel('homeCardHandsDesc'),
        href: searchHref('hands'),
        delay: 'delay-200',
        accent: 'hsl(38 92% 50%)',
      },
    contextHref && {
      title: getLabel('homeCardContextTitle'),
      desc: getLabel('homeCardContextDesc'),
      href: contextHref,
      delay: 'delay-300',
      accent: 'hsl(25 15% 15%)',
    },
  ].filter(Boolean) as Array<{
    title: string;
    desc: string;
    href: string;
    delay: string;
    accent: string;
  }>;
  const visibleCards = exploreCards.filter((card) => card.title || card.desc);

  return (
    <div>
      {/* ── Hero ──────────────────────────────────────────────────────── */}
      <section className="relative w-full overflow-hidden bg-primary">
        <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[460px]">
          {/* Left: text content — spans 5 of 12 cols */}
          <div className="relative z-10 flex items-center py-14 lg:py-20 lg:col-span-5">
            <div className="container mx-auto px-6 md:px-8 lg:pr-0">
              <div className="max-w-xl lg:max-w-lg">
                {/* Eyebrow */}
                {heroEyebrow && (
                  <p className="animate-fade-up text-xs uppercase tracking-[0.3em] text-primary-foreground/45 mb-5 font-medium">
                    {heroEyebrow}
                  </p>
                )}

                {/* Headline */}
                {(heroTitle || heroTitleEmphasis) && (
                  <>
                    <h1
                      className="animate-fade-up delay-100 text-4xl sm:text-5xl lg:text-6xl leading-[0.9] tracking-tight text-white mb-6"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      {heroTitle && <span className="font-light">{heroTitle}</span>}
                      {heroTitle && heroTitleEmphasis && <br />}
                      {heroTitleEmphasis && (
                        <span className="font-semibold italic">{heroTitleEmphasis}</span>
                      )}
                    </h1>

                    {/* Ornamental line */}
                    <div className="animate-draw-line delay-200 w-16 h-px bg-gradient-to-r from-accent to-transparent mb-6" />
                  </>
                )}

                {/* Subtitle */}
                {heroSubtitle && (
                  <p className="animate-fade-up delay-200 text-base text-white/70 leading-relaxed max-w-md font-serif">
                    {heroSubtitle}
                  </p>
                )}

                {/* CTAs */}
                <div className="animate-fade-up delay-400 flex flex-col sm:flex-row gap-3 mt-8">
                  {searchAvailable && (
                    <Button
                      size="lg"
                      className="bg-accent text-accent-foreground hover:bg-accent/90 font-semibold px-7 h-11 shadow-lg shadow-accent/20"
                      asChild
                    >
                      <Link href={defaultSearchHref}>
                        <Search className="h-4 w-4 mr-2" />
                        {t('intro.searchCollection')}
                      </Link>
                    </Button>
                  )}
                  {aboutHref && (
                    <Button
                      size="lg"
                      asChild
                      className="border border-white/25 bg-white/5 text-white hover:bg-white/15 backdrop-blur-sm font-medium px-7 h-11"
                    >
                      <Link href={aboutHref}>
                        <BookOpen className="h-4 w-4 mr-2" />
                        {t('intro.aboutProject')}
                      </Link>
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Right: carousel — spans 7 of 12 cols */}
          <div className="relative hidden lg:block lg:col-span-7 group/carousel overflow-hidden">
            {/* Gradient blend from primary into image */}
            <div
              className="absolute inset-0 z-10 pointer-events-none"
              style={{
                background: 'linear-gradient(105deg, var(--primary) 2%, transparent 30%)',
              }}
            />

            {/* Carousel images */}
            {hasImages ? (
              <div className="absolute inset-0">
                {carouselItems.map((item, i) => {
                  const itemUrl = normalizeCarouselLink(item.url, aboutHref);
                  const slide = (
                    <Image
                      src={getCarouselImageUrl(item.image)}
                      alt={stripHtml(item.title)}
                      fill
                      // Only animate the visible slide — running the ken-burns
                      // transform on hidden (opacity-0) slides is wasted
                      // compositor work, and restarting it on each switch reads
                      // as intentional.
                      className={`object-cover ${i === currentImage ? 'animate-ken-burns' : ''}`}
                      sizes="60vw"
                      priority={i === 0}
                      unoptimized
                    />
                  );
                  return (
                    <div
                      key={item.id ?? i}
                      className={`absolute inset-0 transition-opacity duration-[1.2s] ease-in-out ${
                        i === currentImage ? 'opacity-100 z-[1]' : 'opacity-0'
                      }`}
                    >
                      {itemUrl ? (
                        <Link href={itemUrl} className="block absolute inset-0">
                          {slide}
                        </Link>
                      ) : (
                        slide
                      )}
                    </div>
                  );
                })}
              </div>
            ) : isLoading ? (
              // Only the carousel waits on the fetch; the hero text and explore
              // strip around it are static and render straight away.
              <Skeleton className="absolute inset-0 rounded-none bg-white/10" />
            ) : (
              <div className="absolute inset-0 bg-primary/60" />
            )}

            {/* Subtle vignette over image */}
            <div
              className="absolute inset-0 z-10 pointer-events-none"
              style={{
                background: `linear-gradient(to top, ${shade(37, 55)} 0%, transparent 40%), linear-gradient(to bottom, ${shade(37, 15)} 0%, transparent 20%)`,
              }}
            />

            {/* Prev / Next arrows — appear on hover */}
            {hasImages && carouselItems.length > 1 && (
              <>
                <button
                  onClick={prevSlide}
                  className="absolute left-3 top-1/2 -translate-y-1/2 z-20 h-9 w-9 rounded-full bg-black/30 backdrop-blur-sm text-white/70 hover:bg-black/50 hover:text-white flex items-center justify-center opacity-0 group-hover/carousel:opacity-100 transition-opacity duration-300"
                  aria-label={t('intro.prevSlide')}
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  onClick={nextSlide}
                  className="absolute right-3 top-1/2 -translate-y-1/2 z-20 h-9 w-9 rounded-full bg-black/30 backdrop-blur-sm text-white/70 hover:bg-black/50 hover:text-white flex items-center justify-center opacity-0 group-hover/carousel:opacity-100 transition-opacity duration-300"
                  aria-label={t('intro.nextSlide')}
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </>
            )}

            {/* Caption + dot indicators at bottom */}
            {hasImages && currentItem && (
              <div className="absolute bottom-0 left-0 right-0 z-20 px-5 pb-4 pt-10">
                {/* Caption */}
                <div
                  key={currentImage}
                  className="mb-3"
                  style={{ animation: 'fade-in 0.5s ease both' }}
                >
                  {currentItemUrl ? (
                    <Link
                      href={currentItemUrl}
                      className="text-white text-lg font-semibold hover:text-accent transition-colors truncate block"
                      style={{ fontFamily: 'var(--font-display)' }}
                      dangerouslySetInnerHTML={{ __html: sanitizeHtml(currentItem.title) }}
                    />
                  ) : (
                    <p
                      className="text-white text-lg font-semibold truncate"
                      style={{ fontFamily: 'var(--font-display)' }}
                      dangerouslySetInnerHTML={{ __html: sanitizeHtml(currentItem.title) }}
                    />
                  )}
                </div>

                {/* Dot indicators + counter */}
                {carouselItems.length > 1 && (
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1.5">
                      {carouselItems.map((_, index) => (
                        <button
                          key={index}
                          onClick={() => goToSlide(index)}
                          className={`rounded-full transition-all duration-500 ${
                            index === currentImage
                              ? 'w-6 h-1.5 bg-accent'
                              : 'w-1.5 h-1.5 bg-white/35 hover:bg-white/60'
                          }`}
                          aria-label={t('intro.goToSlide', { n: index + 1 })}
                        />
                      ))}
                    </div>
                    <span className="text-[11px] text-white/40 tabular-nums">
                      {currentImage + 1}/{carouselItems.length}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Mobile-only: background image behind text */}
          {hasImages && currentItem && (
            <div className="absolute inset-0 lg:hidden">
              <Image
                src={getCarouselImageUrl(currentItem.image)}
                alt=""
                fill
                className="object-cover"
                sizes="100vw"
                priority
                unoptimized
              />
              <div
                className="absolute inset-0"
                style={{
                  background: `linear-gradient(135deg, ${shade(45, 94)} 0%, ${shade(56, 85)} 100%)`,
                }}
              />
            </div>
          )}
        </div>
      </section>

      {/* ── Explore strip ─────────────────────────────────────────────── */}
      {visibleCards.length > 0 && (
        <section id="explore" className="py-14 md:py-16">
          <div className="container mx-auto px-6 md:px-8">
            <p className="text-xs uppercase tracking-[0.3em] text-muted-foreground mb-8 text-center">
              {t('intro.discoverCollection')}
            </p>
            <div
              className={cn(
                'grid grid-cols-1 gap-6',
                visibleCards.length === 2 && 'md:grid-cols-2',
                visibleCards.length === 3 && 'md:grid-cols-3'
              )}
            >
              {visibleCards.map((card) => (
                <Link
                  key={card.href}
                  href={card.href}
                  className={`animate-fade-up ${card.delay} group relative bg-card rounded-xl border border-border overflow-hidden shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all duration-300`}
                >
                  <span className="block h-1" style={{ background: card.accent }} />
                  <div className="p-6">
                    {card.title && (
                      <h3
                        className="text-lg font-semibold text-foreground mb-2 group-hover:text-primary transition-colors"
                        style={{ fontFamily: 'var(--font-display)' }}
                      >
                        {card.title}
                      </h3>
                    )}
                    {card.desc && (
                      <p className="text-sm text-muted-foreground leading-relaxed mb-4">
                        {card.desc}
                      </p>
                    )}
                    <span className="inline-flex items-center text-sm font-medium text-primary group-hover:gap-2 gap-1 transition-all">
                      {t('intro.explore')} <ChevronRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
