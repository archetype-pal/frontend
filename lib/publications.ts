import type { PublicationParams } from '@/utils/api';

export const PUBLICATION_KINDS = ['news', 'blogs', 'feature'] as const;
export type PublicationKind = (typeof PUBLICATION_KINDS)[number];

export type PublicationKindConfig = {
  routeBase: string;
  queryFlag: keyof Pick<PublicationParams, 'is_news' | 'is_featured' | 'is_blog_post'>;
  sectionKey: 'news' | 'blogs' | 'featureArticles';
};

export type PublicationChannelFlags = Pick<
  PublicationParams,
  'is_news' | 'is_featured' | 'is_blog_post'
>;

export type PublicationRoute = {
  kind: PublicationKind;
  href: string;
};

// Note: display strings (section title, summary label) live in the
// `content.publicationKinds.<kind>` translation namespace rather than here,
// since this config is a plain object with no access to translations —
// look them up at the call site (see components/content/publication-pages.tsx).
export const PUBLICATION_KIND_CONFIG: Record<PublicationKind, PublicationKindConfig> = {
  news: {
    routeBase: '/publications/news',
    queryFlag: 'is_news',
    sectionKey: 'news',
  },
  blogs: {
    routeBase: '/publications/blogs',
    queryFlag: 'is_blog_post',
    sectionKey: 'blogs',
  },
  feature: {
    routeBase: '/publications/feature',
    queryFlag: 'is_featured',
    sectionKey: 'featureArticles',
  },
};

export function isPublicationKind(value: string): value is PublicationKind {
  return (PUBLICATION_KINDS as readonly string[]).includes(value);
}

export function publicationMatchesKind(
  publication: PublicationChannelFlags,
  kind: PublicationKind
): boolean {
  return publication[PUBLICATION_KIND_CONFIG[kind].queryFlag] === true;
}

export function getPublicationRoutes(
  publication: PublicationChannelFlags,
  slug: string
): PublicationRoute[] {
  const cleanSlug = slug.trim();
  if (!cleanSlug) return [];

  return PUBLICATION_KINDS.filter((kind) => publicationMatchesKind(publication, kind)).map(
    (kind) => ({
      kind,
      href: `${PUBLICATION_KIND_CONFIG[kind].routeBase}/${cleanSlug}`,
    })
  );
}

/** A publication's page under its first kind that is switched on; undefined when it has no public page. */
export function publicationHref(
  publication: PublicationChannelFlags & { slug: string },
  isSectionEnabled: (section: PublicationKindConfig['sectionKey']) => boolean
): string | undefined {
  return getPublicationRoutes(publication, publication.slug).find(({ kind }) =>
    isSectionEnabled(PUBLICATION_KIND_CONFIG[kind].sectionKey)
  )?.href;
}

/** The page listing every publication, of any kind, that carries a tag. */
export function publicationTagHref(tagSlug: string): string {
  return `/publications/tags/${encodeURIComponent(tagSlug)}`;
}

/**
 * A publication date for readers, e.g. "3 March 2025". Empty for a null,
 * empty or malformed value so the UI never shows the literal "Invalid Date".
 */
export function formatPublicationDate(value: string | null): string {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}
