import IntroSection from '@/components/content/intro-section';
import ArticleList from '@/components/content/article-list';
import { getPublications } from '@/utils/api';
import { readSiteFeatures } from '@/lib/site-features-server';
import { readModelLabels } from '@/lib/model-labels-server';
import { getModelLabel, safeLinkHref, type ModelLabelLocale } from '@/lib/model-labels';
import Link from 'next/link';
import { getLocale, getTranslations } from 'next-intl/server';

/** The home page renders without its news or features rather than failing on a backend hiccup. */
function publicationsOrNone(params: { is_news?: boolean; is_featured?: boolean }) {
  return getPublications(params)
    .then((page) => page.results)
    .catch(() => []);
}

export default async function Home() {
  const [t, siteFeatures, modelLabels, locale] = await Promise.all([
    getTranslations('landing'),
    readSiteFeatures(),
    readModelLabels(),
    getLocale(),
  ]);
  const getLabel = (key: 'homeQuote' | 'homeQuoteLinkLabel' | 'homeContextUrl') =>
    getModelLabel(modelLabels.labels, key, locale as ModelLabelLocale);
  const quote = getLabel('homeQuote');
  const quoteLinkLabel = getLabel('homeQuoteLinkLabel');
  const contextHref = safeLinkHref(getLabel('homeContextUrl'));
  const showQuoteLink = contextHref && quoteLinkLabel;
  const showNews = siteFeatures.sections.news !== false;
  const showFeatureArticles = siteFeatures.sections.featureArticles !== false;

  const [newsArticles, featureArticles] = await Promise.all([
    showNews ? publicationsOrNone({ is_news: true }) : Promise.resolve([]),
    showFeatureArticles ? publicationsOrNone({ is_featured: true }) : Promise.resolve([]),
  ]);

  const hasArticles =
    (showNews && newsArticles.length > 0) || (showFeatureArticles && featureArticles.length > 0);

  return (
    <main>
      <IntroSection />

      {/* ── About teaser ─────────────────────────────────────────────── */}
      {(quote || showQuoteLink) && (
        <section className="py-20 md:py-28">
          <div className="container mx-auto px-6 md:px-8">
            <div className="max-w-3xl mx-auto text-center">
              <p className="text-xs uppercase tracking-[0.3em] text-muted-foreground mb-6">
                {t('aboutEyebrow')}
              </p>
              {quote && (
                <blockquote
                  className="text-2xl md:text-3xl lg:text-4xl leading-snug tracking-tight text-foreground font-light"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {quote}
                </blockquote>
              )}
              {showQuoteLink && (
                <div className="mt-8 flex items-center justify-center gap-4">
                  <span className="block w-12 h-px bg-border" />
                  <Link
                    href={contextHref}
                    className="text-sm font-medium text-primary hover:text-primary/80 transition-colors"
                  >
                    {quoteLinkLabel}
                  </Link>
                  <span className="block w-12 h-px bg-border" />
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* ── News & articles ──────────────────────────────────────────── */}
      {hasArticles && (
        <section className="bg-secondary py-20 md:py-24 relative noise-overlay">
          <div className="container relative z-10 mx-auto px-6 md:px-8">
            <p className="text-xs uppercase tracking-[0.3em] text-muted-foreground mb-12 text-center">
              {t('latestEyebrow')}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-16 max-w-5xl mx-auto">
              {showNews && newsArticles.length > 0 && (
                <ArticleList
                  title={t('newsTitle')}
                  articles={newsArticles}
                  moreLink="/publications/news"
                  limit={3}
                />
              )}
              {showFeatureArticles && featureArticles.length > 0 && (
                <ArticleList
                  title={t('featureArticlesTitle')}
                  articles={featureArticles}
                  moreLink="/publications/feature"
                  limit={3}
                />
              )}
            </div>
          </div>
        </section>
      )}
    </main>
  );
}
