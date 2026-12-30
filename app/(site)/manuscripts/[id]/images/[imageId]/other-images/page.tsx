import { redirect } from 'next/navigation';

interface PageProps {
  params: Promise<{ id: string; imageId: string }>;
}

// The image pager's "all images" dialog replaced this tab.
export default async function OtherImagesRedirect({ params }: PageProps) {
  const { id, imageId } = await params;
  redirect(`/manuscripts/${id}/images/${imageId}`);
}
