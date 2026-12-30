import { requireFound } from '@/lib/route-gates';
import { fetchPublicationTag } from '@/components/content/publication-pages';

export default async function PublicationTagLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ tag: string }>;
}) {
  const { tag } = await params;
  await requireFound(fetchPublicationTag(decodeURIComponent(tag)));
  return children;
}
