import { notFound, redirect } from 'next/navigation';

import { fetchPublicationBySlug } from '@/components/content/publication-pages';
import { publicationHref } from '@/lib/publications';
import { readSiteFeatures } from '@/lib/site-features-server';

/** Archetype 2's address of a post, which does not say which section the post is in now. */
export default async function OldPostPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [post, { sections }] = await Promise.all([
    fetchPublicationBySlug(slug),
    readSiteFeatures(),
  ]);
  const href = post && publicationHref(post, (section) => sections[section] !== false);
  if (!href) notFound();
  // Not permanent: an admin can move the post, or switch its section off.
  redirect(href);
}
