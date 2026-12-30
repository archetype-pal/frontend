import { redirect } from 'next/navigation';

interface PageProps {
  params: Promise<{ id: string; imageId: string }>;
}

// The Texts tab is gone: the viewer's Text and Both modes show the same texts.
// Old links to it, or to one of its texts, land on the image instead.
export default async function TextsRedirect({ params }: PageProps) {
  const { id, imageId } = await params;
  redirect(`/manuscripts/${id}/images/${imageId}`);
}
