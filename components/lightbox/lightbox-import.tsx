'use client';

import { newId } from '@/lib/id';
import * as React from 'react';
import { useState } from 'react';
import { toast } from 'sonner';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { Upload, X, FileJson, FileText } from 'lucide-react';
import { useLightboxStore } from '@/stores/lightbox-store';
import type { CollectionItem } from '@/contexts/collection-context';
import { saveImage, type LightboxAnnotation } from '@/lib/lightbox-db';
import type { LightboxImage } from '@/lib/lightbox-db';

interface LightboxImportProps {
  onClose: () => void;
}

export function LightboxImport({ onClose }: LightboxImportProps) {
  const t = useTranslations('lightbox');
  const { loadImages, createWorkspace } = useLightboxStore();
  const [isImporting, setIsImporting] = useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsImporting(true);
    try {
      const text = await file.text();

      if (file.name.endsWith('.json')) {
        await importJSON(text);
      } else if (file.name.endsWith('.xml')) {
        await importTEI(text);
      } else {
        toast.error(t('import.toastUnsupported'));
      }

      onClose();
    } catch (error) {
      console.error('Import failed:', error);
      toast.error(t('import.toastFailed'));
    } finally {
      setIsImporting(false);
    }
  };

  const importJSON = async (jsonText: string) => {
    const data = JSON.parse(jsonText);

    if (data.workspace) {
      // Import workspace
      const workspaceId = await createWorkspace(data.workspace.name || 'Imported Workspace');

      if (data.images && Array.isArray(data.images)) {
        const { saveAnnotation } = await import('@/lib/lightbox-db');
        const imported: LightboxImage[] = [];
        for (let i = 0; i < data.images.length; i++) {
          const imgData = data.images[i] as Record<string, unknown>;
          const lightboxImage: LightboxImage = {
            id: newId('image'),
            originalId: (imgData.originalId as number) ?? 0,
            type: ((imgData.type as string) || 'image') as 'image' | 'graph',
            imageUrl: (imgData.imageUrl as string) || '',
            thumbnailUrl: imgData.thumbnailUrl as string | undefined,
            metadata: (imgData.metadata as LightboxImage['metadata']) || {},
            workspaceId,
            position: (imgData.position as LightboxImage['position']) || { x: 0, y: 0, zIndex: 1 },
            size: (imgData.size as LightboxImage['size']) || { width: 400, height: 400 },
            transform: (imgData.transform as LightboxImage['transform']) || {
              opacity: 1,
              brightness: 100,
              contrast: 100,
              rotation: 0,
              flipX: false,
              flipY: false,
              grayscale: false,
            },
            createdAt: (imgData.createdAt as number) || Date.now(),
            updatedAt: Date.now(),
          };
          await saveImage(lightboxImage);
          imported.push(lightboxImage);
          if (Array.isArray(imgData.annotations)) {
            for (const ann of imgData.annotations as Array<Record<string, unknown>>) {
              await saveAnnotation({
                // Its own id: the exported one may still belong to the original here.
                id: newId('annotation'),
                imageId: lightboxImage.id,
                shape: (ann.shape as LightboxAnnotation['shape']) ?? {
                  type: 'rect',
                  x: 0,
                  y: 0,
                  width: 10,
                  height: 10,
                },
                label: (ann.label as string) ?? '',
                color: (ann.color as string) ?? '#ef4444',
                annotation: ann.annotation ?? ann,
                createdAt: Date.now(),
                updatedAt: Date.now(),
              });
            }
          }
        }
        useLightboxStore.setState((state) => ({
          future: [],
          images: new Map([
            ...state.images,
            ...imported.map((image) => [image.id, image] as const),
          ]),
        }));
      }
    } else if (data.images) {
      // Just images array
      await loadImages(data.images);
    }
  };

  const importTEI = async (xmlText: string) => {
    // Basic TEI XML parsing
    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlText, 'text/xml');
    const surfaces = doc.querySelectorAll('surface');

    if (surfaces.length === 0) {
      toast.error(t('import.toastNoImages'));
      return;
    }

    await createWorkspace('Imported from TEI XML');
    const images: Array<{ id: number; type: string; image_iiif: string; shelfmark: string }> = [];

    surfaces.forEach((surface) => {
      const graphic = surface.querySelector('graphic');
      const url = graphic?.getAttribute('url');
      const desc = surface.querySelector('desc')?.textContent || 'Imported image';

      if (url) {
        images.push({
          id: 0,
          type: 'image',
          image_iiif: url,
          shelfmark: desc,
        });
      }
    });

    if (images.length > 0) {
      await loadImages(images as CollectionItem[]);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center">
      <div className="bg-white rounded-lg shadow-xl max-w-md w-full m-4">
        <div className="p-4 border-b flex items-center justify-between">
          <h3 className="text-lg font-semibold flex items-center gap-2">
            <Upload className="h-5 w-5" />
            {t('import.title')}
          </h3>
          <Button variant="ghost" size="sm" onClick={onClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>

        <div className="p-4 space-y-4">
          <div>
            <label className="text-sm font-medium mb-2 block">{t('import.formatLabel')}</label>
            <div className="space-y-2">
              <div className="flex items-center gap-2 p-3 border rounded-md">
                <FileJson className="h-5 w-5 text-blue-500" />
                <div className="flex-1">
                  <div className="text-sm font-medium">JSON</div>
                  <div className="text-xs text-muted-foreground">{t('import.jsonDesc')}</div>
                </div>
              </div>
              <div className="flex items-center gap-2 p-3 border rounded-md">
                <FileText className="h-5 w-5 text-green-500" />
                <div className="flex-1">
                  <div className="text-sm font-medium">TEI XML</div>
                  <div className="text-xs text-muted-foreground">{t('import.teiDesc')}</div>
                </div>
              </div>
            </div>
          </div>

          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,.xml"
              onChange={handleFileSelect}
              className="hidden"
            />
            <Button
              onClick={() => fileInputRef.current?.click()}
              disabled={isImporting}
              className="w-full"
            >
              <Upload className="h-4 w-4 mr-2" />
              {isImporting ? t('import.importing') : t('import.chooseFile')}
            </Button>
          </div>
        </div>

        <div className="p-4 border-t">
          <Button variant="outline" onClick={onClose} className="w-full">
            Cancel
          </Button>
        </div>
      </div>
    </div>
  );
}
