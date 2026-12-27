'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import {
  PanelLeftClose,
  PanelLeft,
  LogOut,
  User,
  UserCog,
  Keyboard,
  ExternalLink,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useAuth } from '@/contexts/auth-context';
import { useUploadManager } from '@/contexts/upload-manager-context';
import { AccountDialog } from '@/components/auth/account-dialog';
import { ConfirmDialog } from '@/components/backoffice/common/confirm-dialog';
import { Button } from '@/components/ui/button';
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useRecentEntities } from '@/hooks/backoffice/use-recent-entities';
import { mayLeavePage } from '@/hooks/backoffice/use-unsaved-guard';
import { useModelLabels } from '@/contexts/model-labels-context';
import { ApiVersion } from './api-version';

interface BackofficeHeaderProps {
  collapsed: boolean;
  onToggleSidebar: () => void;
  onOpenCommandPalette: () => void;
  onOpenKeyboardShortcuts: () => void;
}

const LINKS_FOR_PAGELESS_SEGMENTS: Record<string, string | null> = {
  'image-texts': '/backoffice/texts',
  'item-parts': null,
};

function useBreadcrumbs(segmentLabels: Record<string, string>) {
  const pathname = usePathname();
  const { entities: recentEntities } = useRecentEntities();
  const segments = pathname.split('/').filter(Boolean);

  return segments.map((segment, index) => {
    const href = '/' + segments.slice(0, index + 1).join('/');
    // `decodeURIComponent` throws URIError on malformed percent-encoding
    // (e.g. a stray `%` from a hand-typed URL). Without the guard, the
    // entire breadcrumb component crashes — and through React's error
    // propagation, the backoffice header along with it. Fall back to the
    // raw segment so the page still renders.
    let decoded: string;
    try {
      decoded = decodeURIComponent(segment);
    } catch {
      decoded = segment;
    }
    let label = segmentLabels[segment] ?? decoded;

    // Try to resolve entity name from recent entities for dynamic segments
    if (!segmentLabels[segment] && index > 1) {
      const entity = recentEntities.find((e) => e.href === href);
      if (entity) {
        label = entity.label;
      } else if (/^\d+$/.test(segment)) {
        // Numeric IDs look better prefixed with #
        label = `#${segment}`;
      }
    }

    const isLast = index === segments.length - 1;
    const linkTo = Object.hasOwn(LINKS_FOR_PAGELESS_SEGMENTS, segment)
      ? LINKS_FOR_PAGELESS_SEGMENTS[segment]
      : href;
    return { href, linkTo, label, isLast };
  });
}

export function BackofficeHeader({
  collapsed,
  onToggleSidebar,
  onOpenCommandPalette,
  onOpenKeyboardShortcuts,
}: BackofficeHeaderProps) {
  const t = useTranslations('backoffice');
  const tAccount = useTranslations('account');
  const { user, logout } = useAuth();
  // Signing out kills the token, and the server-side session of anything still
  // transferring is left to stale-cleanup. Warn rather than lose work silently.
  // This header lives inside UploadManagerProvider, so it can ask directly —
  // no need to teach the auth context about uploads.
  const { activeCount, cancelAll } = useUploadManager();
  const [confirmSignOut, setConfirmSignOut] = React.useState(false);
  const [signingOut, setSigningOut] = React.useState(false);
  const [accountOpen, setAccountOpen] = React.useState(false);
  const accountTriggerRef = React.useRef<HTMLButtonElement>(null);
  const fullName = [user?.first_name, user?.last_name].filter(Boolean).join(' ');
  const displayName = fullName || user?.username || t('header.userFallback');
  const requestSignOut = React.useCallback(() => {
    if (!mayLeavePage()) return;
    if (activeCount > 0) setConfirmSignOut(true);
    else logout();
  }, [activeCount, logout]);
  // Free the server sessions BEFORE signing out. Logout revokes the token, so
  // afterwards the DELETEs would 401 and each abandoned session would keep its
  // filename reserved against other editors until stale-cleanup is run by hand.
  const signOutAfterFreeingSessions = React.useCallback(async () => {
    setSigningOut(true);
    try {
      await cancelAll();
    } catch {
      // Best-effort tidying. Swallowed rather than rethrown: ConfirmDialog
      // calls onConfirm without awaiting it, so a rejection here would escape
      // as an unhandled promise rejection — and a failure to free the sessions
      // must not trap the editor in a session they asked to leave.
    } finally {
      setSigningOut(false);
      logout();
    }
  }, [cancelAll, logout]);
  const { getLabel, getPluralLabel } = useModelLabels();
  const segmentLabels: Record<string, string> = React.useMemo(
    () => ({
      backoffice: t('header.breadcrumbs.backoffice'),
      symbols: t('header.breadcrumbs.symbols'),
      manuscripts: getLabel('appManuscripts'),
      repositories: t('header.breadcrumbs.repositories'),
      publications: t('header.breadcrumbs.publications'),
      events: t('header.breadcrumbs.events'),
      comments: t('header.breadcrumbs.comments'),
      carousel: t('header.breadcrumbs.carousel'),
      pages: t('header.breadcrumbs.pages'),
      scribes: t('header.breadcrumbs.scribes'),
      hands: t('header.breadcrumbs.hands'),
      scripts: t('header.breadcrumbs.scripts'),
      dates: getPluralLabel('date'),
      places: t('header.breadcrumbs.places'),
      formats: t('header.breadcrumbs.formats'),
      sources: t('header.breadcrumbs.sources'),
      annotations: t('header.breadcrumbs.annotations'),
      'annotation-proposals': t('sidebar.annotationProposals'),
      'diplomatic-proposals': t('sidebar.diplomaticProposals'),
      'ml-jobs': t('sidebar.mlJobs'),
      texts: t('header.breadcrumbs.texts'),
      'image-texts': t('header.breadcrumbs.texts'),
      'physical-volumes': t('header.breadcrumbs.physicalVolumes'),
      users: t('header.breadcrumbs.users'),
      'search-engine': t('header.breadcrumbs.searchEngine'),
      translations: t('header.breadcrumbs.translations'),
      'site-features': t('header.breadcrumbs.siteFeatures'),
      new: t('header.breadcrumbs.new'),
    }),
    [getLabel, getPluralLabel, t]
  );
  const crumbs = useBreadcrumbs(segmentLabels);

  return (
    <header className="flex h-14 items-center gap-3 border-b bg-card px-4">
      <Button variant="ghost" size="icon" onClick={onToggleSidebar} className="h-8 w-8 shrink-0">
        {collapsed ? <PanelLeft className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        <span className="sr-only">{t('header.toggleSidebar')}</span>
      </Button>

      <Breadcrumb className="flex-1">
        <BreadcrumbList>
          {crumbs.map((crumb, i) => (
            <React.Fragment key={crumb.href}>
              {i > 0 && <BreadcrumbSeparator />}
              <BreadcrumbItem>
                {crumb.isLast ? (
                  <BreadcrumbPage className="max-w-[200px] truncate">{crumb.label}</BreadcrumbPage>
                ) : crumb.linkTo ? (
                  <BreadcrumbLink asChild>
                    <Link href={crumb.linkTo}>{crumb.label}</Link>
                  </BreadcrumbLink>
                ) : (
                  <span>{crumb.label}</span>
                )}
              </BreadcrumbItem>
            </React.Fragment>
          ))}
        </BreadcrumbList>
      </Breadcrumb>

      <ApiVersion />

      <div className="hidden sm:flex items-center gap-1.5">
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label={t('keyboardShortcuts.openCommandPaletteHint')}
              onClick={onOpenCommandPalette}
              className="inline-flex items-center gap-1 rounded border bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground transition-colors hover:border-accent hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <Keyboard className="h-3 w-3" aria-hidden="true" />
              <span>Ctrl+K</span>
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom">
            {t('keyboardShortcuts.openCommandPaletteHint')}
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label={t('keyboardShortcuts.showShortcutsHint')}
              onClick={onOpenKeyboardShortcuts}
              className="inline-flex items-center rounded border bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground transition-colors hover:border-accent hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              ?
            </button>
          </TooltipTrigger>
          <TooltipContent side="bottom">{t('keyboardShortcuts.showShortcutsHint')}</TooltipContent>
        </Tooltip>
      </div>

      <Button asChild variant="ghost" size="sm" className="gap-2 text-xs">
        <Link href="/" aria-label={t('header.viewPublicSite')} title={t('header.viewPublicSite')}>
          <ExternalLink className="h-4 w-4" />
          <span className="hidden md:inline">{t('header.viewPublicSite')}</span>
        </Link>
      </Button>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            ref={accountTriggerRef}
            variant="ghost"
            size="sm"
            className="gap-2 text-xs"
            aria-label={tAccount('menuLabel', { name: displayName })}
          >
            <User className="h-4 w-4" />
            <span className="hidden sm:inline">
              {user?.first_name || user?.username || t('header.userFallback')}
            </span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel className="font-normal">
            <p className="truncate text-sm font-semibold">{fullName || `@${user?.username}`}</p>
            {fullName && user?.username && (
              <p className="truncate text-xs text-muted-foreground">@{user.username}</p>
            )}
            {user?.email && <p className="truncate text-xs text-muted-foreground">{user.email}</p>}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => setAccountOpen(true)}>
            <UserCog className="mr-2 h-4 w-4" />
            {tAccount('settings')}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={requestSignOut} className="text-destructive">
            <LogOut className="mr-2 h-4 w-4" />
            {t('header.signOut')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <AccountDialog
        open={accountOpen}
        onOpenChange={setAccountOpen}
        returnFocusRef={accountTriggerRef}
        uploadsInFlight={activeCount > 0}
      />

      <ConfirmDialog
        open={confirmSignOut}
        onOpenChange={setConfirmSignOut}
        title={t('uploads.signOutTitle', { count: activeCount })}
        description={t('uploads.signOutDescription')}
        confirmLabel={t('uploads.signOutConfirm')}
        loading={signingOut}
        onConfirm={signOutAfterFreeingSessions}
      />
    </header>
  );
}
