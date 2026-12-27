import { notFound, redirect } from 'next/navigation';
import { isPublicationKind, publicationHref } from '@/lib/publications';
import { readSiteFeatures } from '@/lib/site-features-server';
import {
  fetchPublicationBySlug,
  PublicationListPage,
} from '@/components/content/publication-pages';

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

export default async function PublicationsByKindPage({
  params,
}: {
  params: Promise<{ kind: string }>;
}) {
  const { kind } = await params;
  if (!isPublicationKind(kind)) return openPost(kind);
  return <PublicationListPage kind={kind} />;
}
