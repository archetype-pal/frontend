import { fireEvent, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { TooltipProvider } from '@/components/ui/tooltip';
import { useUnsavedGuard } from '@/hooks/backoffice/use-unsaved-guard';

import { BackofficeHeader } from './backoffice-header';

const order: string[] = [];
const logout = vi.fn(() => void order.push('logout'));
const cancelAll = vi.fn(async () => {
  order.push('cancelAll:start');
  await Promise.resolve();
  order.push('cancelAll:done');
});
let activeCount = 0;
let pathname = '/backoffice/manuscripts';

vi.mock('@/contexts/auth-context', () => ({
  useAuth: () => ({
    user: { username: 'ali', email: 'ali@example.org' },
    logout,
    isAuthenticated: true,
  }),
}));
vi.mock('@/contexts/upload-manager-context', () => ({
  useUploadManager: () => ({ activeCount, cancelAll }),
}));
vi.mock('@/contexts/model-labels-context', () => import('@/test/mocks/model-labels-context'));
vi.mock('@/hooks/backoffice/use-recent-entities', () => ({
  useRecentEntities: () => ({ entities: [], track: vi.fn() }),
}));
vi.mock('next/navigation', () => ({ usePathname: () => pathname }));
vi.mock('./api-version', () => ({ ApiVersion: () => null }));
vi.mock('next-intl', () => ({
  // Render keys so assertions do not depend on the copy.
  useTranslations: () => Object.assign((k: string) => k, { rich: (k: string) => k }),
}));

// Radix menus need pointer-capture APIs jsdom lacks, and there is no
// user-event in this repo. Render the menu inline instead: the behaviour under
// test is which handler the sign-out item calls, not Radix's open/close.
vi.mock('@/components/ui/dropdown-menu', () => {
  const Pass = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
  return {
    DropdownMenu: Pass,
    DropdownMenuTrigger: Pass,
    DropdownMenuContent: Pass,
    DropdownMenuLabel: Pass,
    DropdownMenuSeparator: () => null,
    DropdownMenuItem: ({
      children,
      onClick,
      disabled,
    }: {
      children?: React.ReactNode;
      onClick?: () => void;
      disabled?: boolean;
    }) => (
      <button type="button" onClick={onClick} disabled={disabled}>
        {children}
      </button>
    ),
  };
});

beforeEach(() => {
  vi.clearAllMocks();
  order.length = 0;
  activeCount = 0;
  pathname = '/backoffice/manuscripts';
});

// The header's controls are tooltip-wrapped, so it needs the TooltipProvider
// that BackofficeShell supplies around it in the app. The palette/shortcuts
// callbacks are required props but irrelevant here — these tests are about
// sign-out.
const renderHeader = () =>
  render(
    <TooltipProvider>
      <BackofficeHeader
        collapsed={false}
        onToggleSidebar={vi.fn()}
        onOpenCommandPalette={vi.fn()}
        onOpenKeyboardShortcuts={vi.fn()}
      />
    </TooltipProvider>
  );

describe('signing out with uploads in flight', () => {
  it('signs out immediately when nothing is uploading', () => {
    renderHeader();
    fireEvent.click(screen.getByText('header.signOut'));
    expect(logout).toHaveBeenCalledTimes(1);
  });

  it('asks first on a page with unsaved changes', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderHook(() => useUnsavedGuard(true));
    renderHeader();
    fireEvent.click(screen.getByText('header.signOut'));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(logout).not.toHaveBeenCalled();
    confirm.mockRestore();
  });

  it('frees the server sessions before signing out, not after', async () => {
    // Ordering is the whole point: logout revokes the token, so a DELETE that
    // lands afterwards 401s and the session keeps its filename reserved
    // against other editors until stale-cleanup is run by hand.
    activeCount = 1;
    renderHeader();

    fireEvent.click(screen.getByText('header.signOut'));
    await waitFor(() => screen.getByText('uploads.signOutConfirm'));
    fireEvent.click(screen.getByText('uploads.signOutConfirm'));

    await waitFor(() => expect(logout).toHaveBeenCalled());
    expect(order).toEqual(['cancelAll:start', 'cancelAll:done', 'logout']);
  });

  it('still signs out if freeing the sessions fails', async () => {
    // Cleanup is best-effort; a network hiccup must not trap the editor in a
    // session they asked to leave.
    activeCount = 1;
    cancelAll.mockRejectedValueOnce(new Error('offline'));
    renderHeader();

    fireEvent.click(screen.getByText('header.signOut'));
    await waitFor(() => screen.getByText('uploads.signOutConfirm'));
    fireEvent.click(screen.getByText('uploads.signOutConfirm'));

    await waitFor(() => expect(logout).toHaveBeenCalledTimes(1));
  });

  it('asks first when an upload is running, and only signs out on confirm', async () => {
    activeCount = 2;
    renderHeader();

    fireEvent.click(screen.getByText('header.signOut'));

    // Held back — losing an in-flight transfer silently is the thing to avoid.
    expect(logout).not.toHaveBeenCalled();
    await waitFor(() => screen.getByText('uploads.signOutTitle'));

    fireEvent.click(screen.getByText('uploads.signOutConfirm'));
    await waitFor(() => expect(logout).toHaveBeenCalledTimes(1));
  });
});

describe('user menu', () => {
  it('shows who is signed in', () => {
    renderHeader();

    expect(screen.getByText('@ali')).toBeTruthy();
    expect(screen.getByText('ali@example.org')).toBeTruthy();
  });
});

describe('account settings', () => {
  function openAccountSettings() {
    fireEvent.click(screen.getByRole('button', { name: 'settings' }));
    return screen.findByRole('dialog');
  }

  it('opens from the user menu', async () => {
    renderHeader();

    expect(await openAccountSettings()).toBeTruthy();
  });

  it.each([
    ['holds a password change back while uploads run', 1, true],
    ['allows a password change when nothing is uploading', 0, false],
  ])('%s', async (_case, uploads, disabled) => {
    activeCount = uploads;
    renderHeader();
    const dialog = within(await openAccountSettings());

    fireEvent.mouseDown(dialog.getByRole('tab', { name: 'passwordTab' }), { button: 0 });

    const submit = dialog.getByRole('button', { name: 'updatePassword' }) as HTMLButtonElement;
    expect(submit.disabled).toBe(disabled);
  });
});

describe('header breadcrumbs', () => {
  it('sends the text editor crumb to the texts list, labelled Texts', () => {
    pathname = '/backoffice/image-texts/15';
    renderHeader();

    expect(
      screen.getByRole('link', { name: 'header.breadcrumbs.texts' }).getAttribute('href')
    ).toBe('/backoffice/texts');
    expect(document.querySelector('a[href="/backoffice/image-texts"]')).toBeNull();
  });

  it('labels the texts list crumb Texts, not with its raw segment', () => {
    pathname = '/backoffice/texts';
    renderHeader();

    expect(screen.getByText('header.breadcrumbs.texts')).toBeTruthy();
    expect(screen.queryByText('texts')).toBeNull();
  });

  it('shows the item-parts crumb as text, not a link', () => {
    pathname = '/backoffice/item-parts/5';
    renderHeader();

    expect(screen.getByText('item-parts')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'item-parts' })).toBeNull();
    expect(
      screen.getByRole('link', { name: 'header.breadcrumbs.backoffice' }).getAttribute('href')
    ).toBe('/backoffice');
  });
});
