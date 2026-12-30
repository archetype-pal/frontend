import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import { fetchPublicationTag, PublicationTagPage } from '@/components/content/publication-pages';

type Params = { params: Promise<{ tag: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { tag: slug } = await params;
  const tag = await fetchPublicationTag(decodeURIComponent(slug)).catch(() => null);
  if (!tag) return {};
  const t = await getTranslations('content.publicationsList');
  return { title: t('taggedTitle', { tag: tag.name }) };
}

export default async function PublicationsByTagPage({ params }: Params) {
  const { tag: slug } = await params;
  const tag = await fetchPublicationTag(decodeURIComponent(slug));
  if (!tag) notFound();
  return <PublicationTagPage tag={tag} />;
}
