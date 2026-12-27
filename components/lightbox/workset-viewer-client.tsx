'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { ExternalLink, FolderPlus } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { LightboxViewer } from '@/components/lightbox/lightbox-viewer';
import { useCollection } from '@/contexts/collection-context';
import { getAvailableCollectionName } from '@/lib/collection-storage';
import { useLightboxStore } from '@/stores/lightbox-store';
import type { WorksetDetail } from '@/types/workset';

/**
 * Read-only citable view of a shared workset. Hydrates the (singleton) lightbox
 * store from the fetched payload without writing Dexie, so visiting a shared
 * link never disturbs the visitor's own local lightbox. "Open in Lightbox"
 * persists the payload to Dexie and hands off to the full editable lightbox.
 */
export function WorksetViewerClient({ workset }: { workset: WorksetDetail }) {
  const router = useRouter();
  const t = useTranslations('lightbox');
  const { collections, createCollection } = useCollection();
  const [ready, setReady] = React.useState(false);
  const sharedCollection = workset.payload.collection;

  React.useEffect(() => {
    let cancelled = false;
    useLightboxStore
      .getState()
      .loadWorksetPayload(workset.payload, { persist: false })
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, [workset.payload]);

  const openEditable = async () => {
    const { workspaces, images } = workset.payload;
    const { wouldReplaceWork } = await import('@/lib/lightbox-db');
    if ((await wouldReplaceWork(workspaces, images)) && !confirm(t('session.replaceConfirm'))) {
      return;
    }
    await useLightboxStore.getState().loadWorksetPayload(workset.payload, { persist: true });
    // Pass the target workspace so /lightbox lands on it: the page runs
    // initialize() on mount, which would otherwise reset currentWorkspaceId to
    // the user's oldest local workspace.
    const targetWorkspace = workset.payload.workspaces[0]?.id;
    router.push(
      targetWorkspace ? `/lightbox?workspace=${encodeURIComponent(targetWorkspace)}` : '/lightbox'
    );
  };

  const saveCollectionCopy = () => {
    if (!sharedCollection) return;

    const name = getAvailableCollectionName(collections, sharedCollection.name);
    if (!name || !createCollection(name, sharedCollection.items)) {
      toast.error(t('workset.toastSaveFailed'));
      return;
    }

    toast.success(t('workset.toastSaved', { name }));
    router.push('/collection');
  };

  const ownerName =
    [workset.owner.first_name, workset.owner.last_name].filter(Boolean).join(' ') ||
    workset.owner.username;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold">{workset.title}</h1>
          <p className="text-sm text-muted-foreground">
            {t('workset.sharedBy', { owner: ownerName })}
          </p>
          {workset.description ? (
            <p className="mt-1 max-w-2xl text-sm text-muted-foreground">{workset.description}</p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          {sharedCollection ? (
            <Button type="button" variant="outline" size="sm" onClick={saveCollectionCopy}>
              <FolderPlus className="mr-2 h-4 w-4" />
              {t('workset.saveCollectionCopy')}
            </Button>
          ) : null}
          <Button size="sm" onClick={openEditable}>
            <ExternalLink className="mr-2 h-4 w-4" />
            {t('workset.openInLightbox')}
          </Button>
        </div>
      </div>

      <div className="h-[70vh] min-h-[480px] overflow-hidden rounded-lg border bg-secondary">
        {ready ? (
          <LightboxViewer />
        ) : (
          <div className="flex h-full items-center justify-center text-muted-foreground">
            {t('workset.loading')}
          </div>
        )}
      </div>
    </div>
  );
}
