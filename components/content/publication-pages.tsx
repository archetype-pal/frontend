import { cache, Suspense } from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { getLocale, getTranslations } from 'next-intl/server';
import PaginatedPublications from '@/components/content/paginated-publications';
import BlogPostPreview from '@/components/content/blog-post-preview';
import PublicationComments from '@/components/content/publication-comments';
import {
  getPublicationItem,
  PublicationNotFoundError,
  type Publication,
  type PublicationTag,
  getPublications,
} from '@/utils/api';
import {
  PUBLICATION_KIND_CONFIG,
  publicationHref,
  publicationMatchesKind,
  publicationTagHref,
  type PublicationKind,
} from '@/lib/publications';
import { PageLoadingState } from '@/components/page/page-loading-state';
import { BackofficeLink } from '@/components/common/backoffice-link';
import { readSiteFeatures } from '@/lib/site-features-server';
import { readModelLabels } from '@/lib/model-labels-server';
import { resolveModelLabel, type ModelLabelLocale } from '@/lib/model-labels';

/** One read per request: the route's layout checks it exists, then the page renders it. */
export const fetchPublicationBySlug = cache(async (slug: string): Promise<Publication | null> => {
  try {
    return await getPublicationItem(slug);
  } catch (error) {
    if (error instanceof PublicationNotFoundError) return null;
    throw error;
  }
});

/** The tag with this slug, or null when no publication the tag page can list carries it. */
export const fetchPublicationTag = cache(async (slug: string): Promise<PublicationTag | null> => {
  const [{ results }, { sections }] = await Promise.all([
    getPublications({ keyword: slug, limit: 100 }),
    readSiteFeatures(),
  ]);
  const listed = results.find((item) => publicationHref(item, (key) => sections[key] !== false));
  return listed?.tags?.find((tag) => tag.slug === slug) ?? null;
});

export async function PublicationListPage({ kind }: { kind: PublicationKind }) {
  const config = PUBLICATION_KIND_CONFIG[kind];
  const t = await getTranslations('content');
  const title = t(`publicationKinds.${kind}.title`);
  return (
    <Suspense fallback={<PageLoadingState label={t('blog.loadingPublications')} />}>
      <PaginatedPublications
        title={title}
        categoryFlag={config.queryFlag}
        basePath={config.routeBase}
      />
    </Suspense>
  );
}

export async function PublicationTagPage({ tag }: { tag: PublicationTag }) {
  const t = await getTranslations('content');
  return (
    <Suspense fallback={<PageLoadingState label={t('blog.loadingPublications')} />}>
      <PaginatedPublications
        title={t('publicationsList.taggedTitle', { tag: tag.name })}
        tagSlug={tag.slug}
        basePath={publicationTagHref(tag.slug)}
      />
    </Suspense>
  );
}

export async function publicationMetadata({
  kind,
  slug,
}: {
  kind: PublicationKind;
  slug: string;
}): Promise<Metadata> {
  const [locale, modelLabels, t] = await Promise.all([
    getLocale(),
    readModelLabels(),
    getTranslations('content'),
  ]);
  const siteTitle = resolveModelLabel(modelLabels.labels.siteTitle, locale as ModelLabelLocale);
  const summaryLabel = t(`publicationKinds.${kind}.summaryLabel`);
  const fallbackMetadata: Metadata = {
    title: summaryLabel,
    robots: { index: false, follow: false },
  };
  try {
    const item = await fetchPublicationBySlug(slug);
    if (!item) return fallbackMetadata;
    if (!publicationMatchesKind(item, kind)) return fallbackMetadata;
    const author = [item.author?.first_name, item.author?.last_name].filter(Boolean).join(' ');
    return {
      // The root layout applies a `%s | ${siteTitle}` title template, so
      // return the bare title here to avoid double-suffixing.
      title: item.title,
      description: item.preview || `${item.title} – ${siteTitle} ${summaryLabel}`,
      openGraph: {
        title: item.title,
        description: item.preview || undefined,
        type: 'article',
        ...(author && { authors: [author] }),
        publishedTime: item.published_at ?? undefined,
      },
    };
  } catch {
    return fallbackMetadata;
  }
}

export async function PublicationDetailPage({
  kind,
  item,
}: {
  kind: PublicationKind;
  item: Publication;
}) {
  const config = PUBLICATION_KIND_CONFIG[kind];
  const recent = await getPublications({ [config.queryFlag]: true, limit: 5, offset: 0 });
  const t = await getTranslations('content');
  const title = t(`publicationKinds.${kind}.title`);

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="flex flex-col md:flex-row gap-8">
        <main className="flex-1">
          <div className="mb-2 flex justify-end">
            <BackofficeLink kind="publication" id={item.slug} />
          </div>
          <BlogPostPreview
            key={item.id}
            title={item.title}
            author={[item.author?.first_name, item.author?.last_name].filter(Boolean).join(' ')}
            date={item.published_at ?? ''}
            excerpt={item.content}
            slug={`${config.routeBase}/${item.slug}`}
            tags={item.tags}
            commentsCount={item.number_of_comments}
            showShareBtns
            showReadMoreBtn={false}
            linkComments={item.allow_comments || item.number_of_comments > 0}
          />
          <PublicationComments
            slug={item.slug}
            comments={item.comments ?? []}
            allowComments={item.allow_comments}
          />
        </main>
        <aside className="w-full md:w-80">
          <section className="mb-8">
            <h2 className="text-lg font-serif font-semibold text-foreground border-b border-border pb-2 mb-4">
              {t('blog.recentSection', { title })}
            </h2>
            <ul className="space-y-2">
              {recent.results
                .filter((entry) => entry.slug !== item.slug)
                .slice(0, 5)
                .map((entry) => (
                  <li key={entry.id}>
                    <Link
                      href={`${config.routeBase}/${entry.slug}`}
                      className="text-sm text-primary hover:underline"
                    >
                      {entry.title}
                    </Link>
                  </li>
                ))}
            </ul>
          </section>
          <section>
            <h2 className="text-lg font-serif font-semibold text-foreground border-b border-border pb-2 mb-4">
              {t('blog.backToList')}
            </h2>
            <Link href={config.routeBase} className="text-sm text-primary hover:underline">
              {t('blog.viewAll', { title: title.toLowerCase() })}
            </Link>
          </section>
        </aside>
      </div>
    </div>
  );
}
