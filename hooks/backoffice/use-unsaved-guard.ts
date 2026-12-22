'use client';

import { useEffect } from 'react';
import { useTranslations } from 'next-intl';

const withoutHash = (url: string | null) => (url ?? '').split('#', 1)[0];

let askToLeave: (() => boolean) | null = null;

/**
 * Whether the page may be left; asks first while it has unsaved changes. For
 * code that calls router.push, which no event announces in time.
 */
export const mayLeavePage = () => askToLeave?.() ?? true;

/**
 * Warns before leaving a page with unsaved changes: the browser's own
 * beforeunload prompt for reloads, closed tabs and other sites, and a confirm()
 * for links within the site and for Back and Forward.
 */
export function useUnsavedGuard(dirty: boolean) {
  const t = useTranslations('search');

  useEffect(() => {
    if (!dirty) return;
    let leavingUntil = 0;

    function mayLeave() {
      if (Date.now() < leavingUntil) return true;
      if (!window.confirm(t('discardUnsavedChanges'))) return false;
      // One yes also covers the beforeunload that follows when the router falls
      // back to a full page load. It expires, in case nothing happens.
      leavingUntil = Date.now() + 5000;
      return true;
    }

    function onBeforeUnload(e: BeforeUnloadEvent) {
      if (Date.now() < leavingUntil) return;
      // Modern Chrome/Firefox honor preventDefault() alone, but Safari and
      // Chrome <120 still require setting `returnValue` to actually surface
      // the leave-page dialog. Set both so the guard works cross-browser
      // and unsaved publication/manuscript edits aren't silently lost.
      e.preventDefault();
      e.returnValue = '';
    }

    // Back and Forward. By popstate it is too late: the router has left the page.
    // Chrome lets a page refuse only once until the user next clicks or types in it.
    function onNavigate(e: NavigateEvent) {
      if (e.navigationType !== 'traverse' || !e.cancelable) return;
      if (withoutHash(e.destination.url) === withoutHash(window.location.href)) return;
      if (!mayLeave()) e.preventDefault();
    }

    // Intercept link clicks within the page that use Next.js navigation
    function onClickCapture(e: MouseEvent) {
      const anchor = (e.target as HTMLElement).closest('a');
      if (!anchor?.href) return;

      // Opens elsewhere, downloads, or stays on this page.
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      if ((anchor.target && anchor.target !== '_self') || anchor.hasAttribute('download')) return;
      if (withoutHash(anchor.href) === withoutHash(window.location.href)) return;
      // Another site: beforeunload asks.
      if (anchor.origin !== window.location.origin) return;

      if (!mayLeave()) {
        e.preventDefault();
        e.stopPropagation();
      }
    }

    askToLeave = mayLeave;
    window.addEventListener('beforeunload', onBeforeUnload);
    // Missing in Safari before 26.2 and Firefox before 147, which then do not ask here.
    window.navigation?.addEventListener('navigate', onNavigate);
    document.addEventListener('click', onClickCapture, true);

    return () => {
      if (askToLeave === mayLeave) askToLeave = null;
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.navigation?.removeEventListener('navigate', onNavigate);
      document.removeEventListener('click', onClickCapture, true);
    };
  }, [dirty, t]);
}
