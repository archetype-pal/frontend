import { notFound, redirect } from 'next/navigation';
import { fetchPublicationBySlug } from '@/components/content/publication-pages';
import { requireSection } from '@/lib/route-gates';
import { isPublicationKind, PUBLICATION_KIND_CONFIG, publicationHref } from '@/lib/publications';
import { readSiteFeatures } from '@/lib/site-features-server';

/** `/publications/<slug>` finds a post without naming its section, for links that do not know it. */
async function openPost(slug: string): Promise<never> {
  const [post, { sections }] = await Promise.all([
    fetchPublicationBySlug(slug),
    readSiteFeatures(),
  ]);
  const href = post && publicationHref(post, (section) => sections[section] !== false);
  if (!href) notFound();
  redirect(href);
}

export default async function PublicationKindLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ kind: string }>;
}) {
  const { kind } = await params;
  if (!isPublicationKind(kind)) return openPost(kind);
  await requireSection(PUBLICATION_KIND_CONFIG[kind].sectionKey);
  return children;
}
