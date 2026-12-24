import Link from 'next/link';
import { ExternalLink } from 'lucide-react';
import { getLocale, getTranslations } from 'next-intl/server';
import { readModelLabels } from '@/lib/model-labels-server';
import { resolveModelLabel, safeLinkHref, type ModelLabelLocale } from '@/lib/model-labels';
import { getMenuHeadings, getPublishedPages } from '@/lib/pages-server';
import { isListedUnderAbout, pageHref, resolvePageText, type PageLocale } from '@/lib/pages';
import { readSiteFeatures } from '@/lib/site-features-server';
import { fetchPartners, getCarouselImageUrl } from '@/utils/api';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

// lucide-react dropped brand marks (incl. GitHub) in v1, so the GitHub logo is
// rendered as an inline SVG. Uses currentColor to match the adjacent icons.
function GithubIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23A11.509 11.509 0 0112 5.803c1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222 0 1.606-.014 2.898-.014 3.293 0 .322.216.694.825.576C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
    </svg>
  );
}

/** Footer copy with `[text](url)` links. A link whose URL isn't safe keeps only its text. */
function LinkedText({ text }: { text: string }) {
  // The capture groups make `split` yield: plain, text, url, plain, text, url, ..., plain.
  // A URL may hold balanced parentheses, as Wikipedia's do.
  const parts = text.split(/\[([^[\]]+)\]\(((?:[^\s()]|\([^\s()]*\))+)\)/);
  return parts.map((part, index) => {
    if (index % 3 === 2) return null;
    const href = index % 3 === 1 ? safeLinkHref(parts[index + 1]) : null;
    if (!href) return part;
    return (
      <Link
        key={index}
        href={href}
        className="underline underline-offset-2 hover:text-white transition-colors"
      >
        {part}
      </Link>
    );
  });
}

export default async function Footer() {
  const [t, rawLocale, modelLabels, pages, menuHeadings, siteFeatures, partners] =
    await Promise.all([
      getTranslations('nav.footer'),
      getLocale(),
      readModelLabels(),
      getPublishedPages(),
      getMenuHeadings(),
      readSiteFeatures(),
      fetchPartners().catch(() => []),
    ]);
  const locale = rawLocale as ModelLabelLocale;
  const getLabel = (
    key: 'siteTitle' | 'footerLine1' | 'footerLine2' | 'footerBottomLine' | 'homeAboutUrl'
  ) => resolveModelLabel(modelLabels.labels[key], locale);
  const aboutHref = safeLinkHref(getLabel('homeAboutUrl'));
  // With About off, its pages 404 (see app/(site)/about/[slug]/page.tsx), so
  // they can't be quick links either.
  const aboutOff = siteFeatures.sections.about === false;
  const quickLinkPages = pages
    .filter((page) => page.include_in_quick_link)
    .filter((page) => !(aboutOff && isListedUnderAbout(page.menu_heading, menuHeadings)))
    .map((page) => ({
      href: pageHref(page.slug),
      label: resolvePageText(page.title, locale as PageLocale) || page.slug,
    }));

  return (
    <footer className="bg-primary text-primary-foreground mt-16">
      <div className="container mx-auto px-6 py-12">
        {/* Main footer grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-10 mb-10">
          {/* About column */}
          <div className="space-y-3">
            <h2 className="font-serif text-lg font-semibold tracking-tight">
              {getLabel('siteTitle')}
            </h2>
            {[getLabel('footerLine1'), getLabel('footerLine2')]
              .filter(Boolean)
              .map((line, index) => (
                <p key={index} className="text-sm text-primary-foreground/85">
                  <LinkedText text={line} />
                </p>
              ))}
          </div>

          {/* Links column */}
          <div className="space-y-3">
            <h2 className="font-serif text-lg font-semibold tracking-tight">{t('quickLinks')}</h2>
            <ul className="space-y-2 text-sm">
              {quickLinkPages.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-primary-foreground/85 hover:text-white transition-colors"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
              <li>
                <Link
                  href="/login"
                  className="text-primary-foreground/85 hover:text-white transition-colors"
                >
                  {t('logIn')}
                </Link>
              </li>
            </ul>
          </div>

          {/* Partners column */}
          {partners.length > 0 && (
            <div className="space-y-3">
              <h2 className="font-serif text-lg font-semibold tracking-tight">{t('partners')}</h2>
              <TooltipProvider delayDuration={150}>
                <div className="flex flex-wrap gap-4">
                  {partners.map((partner) => {
                    const logoCard = (
                      <div className="bg-white/90 rounded-md p-3 flex items-center justify-center w-48 h-24">
                        {/* oxlint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={getCarouselImageUrl(partner.logo)}
                          alt={partner.name}
                          width={168}
                          height={72}
                          loading="lazy"
                          className="max-w-full max-h-full w-auto h-auto object-contain"
                        />
                      </div>
                    );
                    const trigger = partner.url ? (
                      <Link href={partner.url} target="_blank" rel="noopener noreferrer">
                        {logoCard}
                      </Link>
                    ) : (
                      <div>{logoCard}</div>
                    );
                    return (
                      <Tooltip key={partner.id}>
                        <TooltipTrigger asChild>{trigger}</TooltipTrigger>
                        <TooltipContent className="bg-white text-primary">
                          {partner.name}
                        </TooltipContent>
                      </Tooltip>
                    );
                  })}
                </div>
              </TooltipProvider>
            </div>
          )}
        </div>

        {/* Bottom bar */}
        <div className="border-t border-primary-foreground/20 pt-6 flex flex-col md:flex-row items-center justify-between gap-4">
          <p className="text-xs text-primary-foreground/85 text-center md:text-left max-w-2xl">
            <LinkedText text={getLabel('footerBottomLine')} />
          </p>
          <div className="flex items-center gap-3">
            <Link
              href="https://archetype-pal.ink"
              className="text-xs whitespace-nowrap text-primary-foreground/85 hover:text-white transition-colors"
            >
              {t('poweredBy')}
            </Link>
            <Link
              href="https://github.com/archetype-pal"
              className="text-primary-foreground/85 hover:text-white transition-colors"
              aria-label={t('githubLabel')}
            >
              <GithubIcon className="h-5 w-5" />
            </Link>
            {aboutHref && (
              <Link
                href={aboutHref}
                className="text-primary-foreground/85 hover:text-white transition-colors"
                aria-label={t('projectWebsiteLabel')}
              >
                <ExternalLink className="h-5 w-5" />
              </Link>
            )}
          </div>
        </div>
      </div>
    </footer>
  );
}
