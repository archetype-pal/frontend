'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Bookmark, FolderOpen, GitCompare, Link2, Loader2, Save, X } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { toast } from 'sonner';

import { SavedSetupsDialog } from '@/components/compare/saved-setups-dialog';
import { SetupNameDialog } from '@/components/compare/setup-name-dialog';
import { MiradorViewer, type WindowViews } from '@/components/compare/mirador-viewer';
import { Button } from '@/components/ui/button';
import {
  COMPARE_ITEMS_PARAM,
  createCompareShareUrl,
  parseCompareSearchParams,
  type CompareViews,
} from '@/lib/compare-setup';
import { copyLink } from '@/lib/copy-link';
import { getManifestUrl } from '@/lib/iiif-manifest';
import { coerceLocale } from '@/lib/locale';
import { resolveCompareItems } from '@/lib/manuscript-compare';
import {
  useCompareSetupsHydrated,
  useCompareSetupsStore,
  type SavedCompareSetup,
} from '@/stores/compare-setups-store';
import {
  MAX_COMPARE_ITEMS,
  useCompareStore,
  useCompareStoreHydrated,
  type CompareItem,
} from '@/stores/compare-store';

function defaultSetupName(items: CompareItem[]): string {
  return items.map((item) => item.shelfmark || item.displayLabel).join(' · ');
}

/** The current views as Mirador wants them: by manifest URL. */
function viewsByManifest(): WindowViews {
  const { items, views } = useCompareStore.getState();
  const byManifest: WindowViews = {};
  for (const item of items) {
    const view = views[item.itemPartId];
    if (view) byManifest[getManifestUrl(item.itemPartId)] = view;
  }
  return byManifest;
}

/** Records what Mirador reports, for the manuscripts still selected. */
function recordViews(reported: WindowViews) {
  const { items, views, setViews } = useCompareStore.getState();
  const next: CompareViews = {};
  for (const item of items) {
    const view = reported[getManifestUrl(item.itemPartId)] ?? views[item.itemPartId];
    if (view) next[item.itemPartId] = view;
  }
  setViews(next);
}

/**
 * Opens the comparison a shared link describes (`?m=…&v=…`) once the session
 * selection has loaded, then drops the query so a reload keeps whatever the
 * reader did next. Returns true while a link is pending; it starts true when
 * the page was opened from one, so the empty state never flashes first.
 */
function useSharedCompareLink(hydrated: boolean): boolean {
  const t = useTranslations('compare.page');
  const router = useRouter();
  const replaceSelection = useCompareStore((state) => state.replaceSelection);
  const [pending, setPending] = React.useState(
    () =>
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).has(COMPARE_ITEMS_PARAM)
  );
  // Handled once per page load. Deliberately no cancellation on cleanup: under
  // StrictMode the effect is torn down and re-run, and the re-run is skipped by
  // this ref, so cancelling the first run would drop the link.
  const handled = React.useRef(false);

  React.useEffect(() => {
    if (!hydrated || handled.current) return;
    handled.current = true;
    const parsed = parseCompareSearchParams(window.location.search, MAX_COMPARE_ITEMS);
    if (!parsed) return;

    void (async () => {
      const { items, missing } =
        parsed.itemPartIds.length > 0
          ? await resolveCompareItems(parsed.itemPartIds, useCompareStore.getState().items)
          : { items: [], missing: [] };
      if (items.length > 0) {
        replaceSelection(items, parsed.views, null);
      }
      if (items.length === 0) {
        toast.error(t('linkNothingFound'));
      } else if (missing.length > 0) {
        toast.warning(t('linkMissingItems', { count: missing.length }));
      } else if (parsed.hadInvalidParts) {
        toast.warning(t('linkPartlyInvalid'));
      }
      setPending(false);
      // Unless the reader has gone elsewhere meanwhile.
      if (window.location.pathname === '/compare') router.replace('/compare', { scroll: false });
    })();
  }, [hydrated, replaceSelection, router, t]);

  return pending;
}

export default function ComparePage() {
  const t = useTranslations('compare.page');
  const tSetups = useTranslations('compare.setups');
  const locale = coerceLocale(useLocale());
  const hydrated = useCompareStoreHydrated();
  const setupsHydrated = useCompareSetupsHydrated();
  const items = useCompareStore((state) => state.items);
  const activeSetupId = useCompareStore((state) => state.activeSetupId);
  const viewRevision = useCompareStore((state) => state.viewRevision);
  const removeItem = useCompareStore((state) => state.removeItem);
  const clear = useCompareStore((state) => state.clear);
  const replaceSelection = useCompareStore((state) => state.replaceSelection);
  const setActiveSetupId = useCompareStore((state) => state.setActiveSetupId);
  const setups = useCompareSetupsStore((state) => state.setups);
  const createSetup = useCompareSetupsStore((state) => state.create);
  const updateSetup = useCompareSetupsStore((state) => state.update);
  const resolvingLink = useSharedCompareLink(hydrated);

  const [saveDialogOpen, setSaveDialogOpen] = React.useState(false);
  const [listOpen, setListOpen] = React.useState(false);

  // A setup deleted elsewhere (another tab, the list's Delete) is no longer "active".
  const activeSetup = setupsHydrated
    ? (setups.find((setup) => setup.id === activeSetupId) ?? null)
    : null;

  const manifestUrls = React.useMemo(
    () => items.map((item) => getManifestUrl(item.itemPartId)),
    [items]
  );

  const handleSave = () => {
    const { items: current, views } = useCompareStore.getState();
    if (activeSetup && updateSetup(activeSetup.id, current, views)) {
      toast.success(t('updatedToast', { name: activeSetup.name }));
      return;
    }
    setSaveDialogOpen(true);
  };

  const handleSaveAsNew = (name: string) => {
    const { items: current, views } = useCompareStore.getState();
    const setup = createSetup(name, current, views);
    setActiveSetupId(setup.id);
    toast.success(t('savedToast', { name: setup.name }));
  };

  const handleCopyLink = () => {
    const { items: current, views } = useCompareStore.getState();
    const url = createCompareShareUrl(
      { itemPartIds: current.map((item) => item.itemPartId), views },
      window.location.origin
    );
    void copyLink(url, { copied: t('linkCopied'), failed: t('linkCopyFailed') });
  };

  const handleOpenSetup = (setup: SavedCompareSetup) => {
    replaceSelection(setup.items, setup.views, setup.id);
    setListOpen(false);
  };

  const savedSetupsDialog = (
    <SavedSetupsDialog
      open={listOpen}
      onOpenChange={setListOpen}
      activeSetupId={activeSetup?.id ?? null}
      onOpenSetup={handleOpenSetup}
    />
  );

  if (!hydrated || resolvingLink) {
    return (
      <div className="container mx-auto flex items-center justify-center gap-2 px-4 py-24 text-muted-foreground">
        <h1 className="sr-only">{t('title')}</h1>
        <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
        {/* Not before hydration: the server can't see the query, so it renders no text. */}
        {hydrated && resolvingLink ? <span>{t('loadingLink')}</span> : null}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="container mx-auto px-4 py-16 sm:py-20">
        <div className="max-w-2xl mx-auto text-center">
          <div className="inline-flex items-center justify-center w-24 h-24 rounded-full bg-linear-to-br from-gray-50 to-gray-100 mb-6 shadow-sm">
            <GitCompare className="h-12 w-12 text-muted-foreground" />
          </div>
          <h1 className="text-4xl font-bold mb-4 text-foreground">{t('title')}</h1>
          <p className="text-muted-foreground text-lg mb-10 leading-relaxed max-w-md mx-auto">
            {t('emptyTitle')}
            {' — '}
            {t('emptyDescription')}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link href="/search/manuscripts">
              <Button size="lg">{t('browseManuscripts')}</Button>
            </Link>
            {setups.length > 0 ? (
              <Button size="lg" variant="outline" onClick={() => setListOpen(true)}>
                <FolderOpen className="mr-2 h-4 w-4" />
                {t('savedSetupsButton')}
              </Button>
            ) : null}
          </div>
        </div>
        {savedSetupsDialog}
      </div>
    );
  }

  return (
    // Fill the viewport below the sticky header (which publishes its height as
    // --site-header-h), so Mirador's windows get every pixel the page can spare.
    <div className="flex h-[calc(100dvh-var(--site-header-h,4rem))] min-h-[28rem] flex-col">
      <h1 className="sr-only">{t('title')}</h1>
      <div className="flex flex-wrap items-center gap-2 border-b bg-background px-3 py-1.5">
        {activeSetup ? (
          <span
            className="flex max-w-[16rem] items-center gap-1.5 truncate text-sm font-medium"
            title={t('activeSetupLabel', { name: activeSetup.name })}
          >
            <Bookmark className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
            <span className="sr-only">{t('activeSetupLabel', { name: activeSetup.name })}</span>
            <span className="truncate" aria-hidden>
              {activeSetup.name}
            </span>
          </span>
        ) : null}
        <ul className="flex min-w-0 flex-wrap items-center gap-1.5">
          {items.map((item) => (
            <li
              key={item.itemPartId}
              className="flex items-center gap-1 rounded-full border bg-card py-0.5 pl-2.5 pr-1 text-xs"
            >
              <Link
                href={`/manuscripts/${item.itemPartId}`}
                className="max-w-[14rem] truncate hover:text-primary hover:underline"
                title={item.displayLabel}
              >
                {item.shelfmark || item.displayLabel}
              </Link>
              <button
                type="button"
                onClick={() => removeItem(item.itemPartId)}
                aria-label={t('removeItem', { label: item.displayLabel })}
                className="rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
        <div className="ml-auto flex shrink-0 flex-wrap items-center gap-1">
          <Button size="sm" variant="ghost" onClick={handleSave}>
            <Save className="h-4 w-4 lg:mr-1.5" aria-hidden />
            <span className="sr-only lg:not-sr-only">{t('saveButton')}</span>
          </Button>
          {activeSetup ? (
            <Button size="sm" variant="ghost" onClick={() => setSaveDialogOpen(true)}>
              {t('saveAsNewButton')}
            </Button>
          ) : null}
          <Button size="sm" variant="ghost" onClick={() => setListOpen(true)}>
            <FolderOpen className="h-4 w-4 lg:mr-1.5" aria-hidden />
            <span className="sr-only lg:not-sr-only">{t('savedSetupsButton')}</span>
          </Button>
          <Button size="sm" variant="ghost" onClick={handleCopyLink}>
            <Link2 className="h-4 w-4 lg:mr-1.5" aria-hidden />
            <span className="sr-only lg:not-sr-only">{t('copyLinkButton')}</span>
          </Button>
          <Button size="sm" variant="outline" onClick={clear}>
            {t('clearButton')}
          </Button>
        </div>
      </div>

      <MiradorViewer
        key={viewRevision}
        manifestUrls={manifestUrls}
        getInitialViews={viewsByManifest}
        onViewsChange={(views) => {
          // The viewer of the previous comparison reports once more as it closes.
          if (useCompareStore.getState().viewRevision === viewRevision) recordViews(views);
        }}
        language={locale}
        className="min-h-0 w-full flex-1"
      />

      <SetupNameDialog
        open={saveDialogOpen}
        onOpenChange={setSaveDialogOpen}
        title={tSetups('saveDialogTitle')}
        description={tSetups('saveDialogDescription')}
        initialName={defaultSetupName(items)}
        onSubmit={handleSaveAsNew}
      />
      {savedSetupsDialog}
    </div>
  );
}
