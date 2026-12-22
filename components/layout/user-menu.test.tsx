import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { UserProfile } from '@/types';

const { authState, logout } = vi.hoisted(() => ({
  authState: { user: null as UserProfile | null },
  logout: vi.fn(),
}));

vi.mock('@/contexts/auth-context', () => ({
  useAuth: () => ({ user: authState.user, logout }),
}));
vi.mock('@/components/auth/account-dialog', () => ({
  AccountDialog: ({ open }: { open: boolean }) => (open ? <p>account dialog open</p> : null),
}));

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
      onSelect,
    }: {
      children?: React.ReactNode;
      onSelect?: () => void;
    }) => (
      <button type="button" onClick={onSelect}>
        {children}
      </button>
    ),
  };
});

import { useUnsavedGuard } from '@/hooks/backoffice/use-unsaved-guard';
import { UserMenu } from './user-menu';

const CAPABILITIES = {
  annotate: true,
  annotate_editorially: false,
  read_drafts: false,
  manage: false,
};

function signIn(overrides: Partial<UserProfile> = {}) {
  authState.user = {
    id: 7,
    username: 'ada',
    first_name: 'Ada',
    last_name: 'King',
    email: 'ada@example.org',
    is_staff: false,
    is_superuser: false,
    capabilities: CAPABILITIES,
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  signIn();
});

describe('UserMenu', () => {
  it('names its button after the signed-in user, falling back to the username', () => {
    const { unmount } = render(<UserMenu />);
    expect(screen.getByRole('button', { name: 'Account menu: Ada King' })).toBeTruthy();
    unmount();

    signIn({ first_name: '', last_name: '' });
    render(<UserMenu />);
    expect(screen.getByRole('button', { name: 'Account menu: ada' })).toBeTruthy();
  });

  it('shows who is signed in', () => {
    render(<UserMenu />);

    expect(screen.getByText('Ada King')).toBeTruthy();
    expect(screen.getByText('@ada')).toBeTruthy();
    expect(screen.getByText('ada@example.org')).toBeTruthy();
  });

  it('opens the account settings', () => {
    render(<UserMenu />);
    expect(screen.queryByText('account dialog open')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Account settings' }));

    expect(screen.getByText('account dialog open')).toBeTruthy();
  });

  it('signs out', () => {
    render(<UserMenu />);

    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(logout).toHaveBeenCalledTimes(1);
  });

  it('asks before signing out of a page with unsaved changes', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderHook(() => useUnsavedGuard(true));
    render(<UserMenu />);

    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(confirm).toHaveBeenCalledTimes(1);
    expect(logout).not.toHaveBeenCalled();
    confirm.mockRestore();
  });

  it('links to the backoffice only for users who may manage', () => {
    const { unmount } = render(<UserMenu />);
    expect(screen.queryByRole('link', { name: 'Backoffice' })).toBeNull();
    unmount();

    signIn({ capabilities: { ...CAPABILITIES, manage: true } });
    render(<UserMenu />);
    expect(screen.getByRole('link', { name: 'Backoffice' }).getAttribute('href')).toBe(
      '/backoffice'
    );
  });
});
