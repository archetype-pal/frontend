import { getTranslations } from 'next-intl/server';
import { loadImage } from '../image';

interface PageProps {
  params: Promise<{ id: string; imageId: string }>;
}

export default async function CopyrightTabPage({ params }: PageProps) {
  const { imageId } = await params;
  const [image, t] = await Promise.all([
    loadImage(imageId),
    getTranslations('manuscript.copyright'),
  ]);
  const { attribution, rights_statement: rightsStatement } = image?.rights ?? {};

  if (!attribution && !rightsStatement) {
    return <p className="px-4 py-6 text-sm text-muted-foreground">{t('none')}</p>;
  }

  return (
    <dl className="max-w-3xl space-y-4 px-4 py-6 text-sm">
      {attribution && (
        <div>
          <dt className="font-medium">{t('notice')}</dt>
          <dd className="mt-1">{attribution}</dd>
        </div>
      )}
      {rightsStatement && (
        <div>
          <dt className="font-medium">{t('rightsStatement')}</dt>
          <dd className="mt-1">
            <a
              href={rightsStatement}
              target="_blank"
              rel="noopener noreferrer"
              className="break-all text-primary underline underline-offset-2"
            >
              {rightsStatement}
            </a>
          </dd>
        </div>
      )}
    </dl>
  );
}
