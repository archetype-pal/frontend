/** @vitest-environment jsdom */
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { toast } from 'sonner';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import UsersPage from './page';
import { renderWithQueryClient } from '@/test/render';

const { proxyFetch, logout } = vi.hoisted(() => ({ proxyFetch: vi.fn(), logout: vi.fn() }));

vi.mock('@/contexts/auth-context', () => ({
  useAuth: () => ({ isAuthenticated: true, user: { id: 1, username: 'user001' }, logout }),
}));
vi.mock('sonner', () => import('@/test/mocks/sonner'));
vi.mock('@/lib/api-fetch', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api-fetch')>()),
  proxyFetch,
}));

const USERS = '/api/v1/auth/management/users/';
const EMAIL_SETTING = '/api/v1/media/management/comments/email-setting/?user=1';

function user(id: number) {
  return {
    id,
    username: `user${String(id).padStart(3, '0')}`,
    email: `user${id}@example.test`,
    first_name: '',
    last_name: '',
    is_staff: false,
    is_superuser: false,
    is_active: true,
    date_joined: '2026-01-01T00:00:00Z',
    last_login: null,
  };
}

function page(from: number, to: number, next: string | null) {
  const results = Array.from({ length: to - from + 1 }, (_, i) => user(from + i));
  return { ok: true, json: async () => ({ count: 105, next, previous: null, results }) };
}

const renderPage = () => renderWithQueryClient(<UsersPage />, { tooltip: true });

describe('<UsersPage>', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    proxyFetch.mockReset();
    proxyFetch.mockImplementation(async (path: string) =>
      path.includes('offset=100')
        ? page(101, 105, null)
        : page(1, 100, `http://api.test${USERS}?limit=100&offset=100`)
    );
  });

  it('lists the users from every page of the API', async () => {
    renderPage();

    expect(await screen.findByText('1–20 of 105')).toBeTruthy();
    expect(proxyFetch).toHaveBeenCalledTimes(2);
    expect(proxyFetch.mock.calls[1][0]).toContain('offset=100');
  });

  it('shows no email addresses in the table', async () => {
    renderPage();

    expect(await screen.findByText('user001')).toBeTruthy();
    expect(screen.queryByText('user1@example.test')).toBeNull();
  });

  describe('sorting by role and status', () => {
    const shownUsernames = () => screen.getAllByText(/^user\d{3}$/).map((cell) => cell.textContent);

    beforeEach(() => {
      const results = [
        { ...user(1), is_active: false },
        { ...user(2), is_superuser: true, is_staff: true },
        { ...user(3), is_staff: true },
        user(4),
      ];
      proxyFetch.mockImplementation(async () => ({
        ok: true,
        json: async () => ({ count: results.length, next: null, previous: null, results }),
      }));
    });

    it('lists superusers, then staff, then other users, and the reverse on a second click', async () => {
      renderPage();
      await screen.findByText('user004');

      fireEvent.click(screen.getByRole('button', { name: /^Role/ }));
      expect(shownUsernames()).toEqual(['user002', 'user003', 'user001', 'user004']);

      fireEvent.click(screen.getByRole('button', { name: /^Role/ }));
      expect(shownUsernames()).toEqual(['user001', 'user004', 'user003', 'user002']);
    });

    it('lists active users before inactive ones', async () => {
      renderPage();
      await screen.findByText('user004');

      fireEvent.click(screen.getByRole('button', { name: /^Status/ }));

      expect(shownUsernames()).toEqual(['user002', 'user003', 'user004', 'user001']);
    });
  });

  describe('the comment email switch in the edit dialog', () => {
    function serve(first: ReturnType<typeof user>, settingFails = false) {
      proxyFetch.mockImplementation(async (path: string, init?: RequestInit) => {
        if (path === EMAIL_SETTING && settingFails)
          return { ok: false, status: 403, json: async () => ({ detail: 'Not allowed' }) };
        if (path === EMAIL_SETTING)
          return {
            ok: true,
            json: async () => JSON.parse(String(init?.body ?? '{"email_enabled":true}')),
          };
        if (path === `${USERS}1/`) return { ok: true, json: async () => first };
        return {
          ok: true,
          json: async () => ({ count: 1, next: null, previous: null, results: [first] }),
        };
      });
    }

    async function openEdit() {
      renderPage();
      await screen.findByText('user001');
      fireEvent.click(document.querySelector('.lucide-pencil')!.closest('button')!);
      await screen.findByRole('switch', { name: 'Superuser' });
    }

    const emailSwitch = () =>
      screen.queryByRole('switch', { name: 'Email about comments awaiting approval' });

    it('shows only while the user is a superuser', async () => {
      serve(user(1));
      await openEdit();

      expect(emailSwitch()).toBeNull();
      fireEvent.click(screen.getByRole('switch', { name: 'Superuser' }));
      expect(emailSwitch()).toBeTruthy();
    });

    it('is saved for that user with the rest of the form', async () => {
      serve({ ...user(1), is_superuser: true });
      await openEdit();

      await waitFor(() => expect(emailSwitch()?.hasAttribute('disabled')).toBe(false));
      expect(emailSwitch()?.getAttribute('aria-checked')).toBe('true');
      fireEvent.click(emailSwitch()!);
      expect(proxyFetch.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false);
      fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

      await waitFor(() =>
        expect(proxyFetch).toHaveBeenCalledWith(
          EMAIL_SETTING,
          expect.objectContaining({ method: 'PATCH', body: '{"email_enabled":false}' })
        )
      );
    });

    it('cannot be switched when the user has no email address', async () => {
      serve({ ...user(1), email: '', is_superuser: true });
      await openEdit();

      const toggle = await screen.findByRole('switch', {
        name: 'Email about comments awaiting approval',
        description: 'Add an email address to receive these emails.',
      });
      await waitFor(() => expect(toggle.getAttribute('aria-checked')).toBe('true'));

      expect(toggle.hasAttribute('disabled')).toBe(true);
    });

    it('says why it is unavailable when the setting cannot be loaded', async () => {
      serve({ ...user(1), is_superuser: true }, true);
      await openEdit();

      const toggle = await screen.findByRole('switch', {
        name: 'Email about comments awaiting approval',
        description: 'Could not load this setting: Not allowed',
      });

      expect(toggle.hasAttribute('disabled')).toBe(true);
    });
  });

  describe('when a save ends your own session', () => {
    const held = new Map<string, () => void>();

    function serve({ hold = [] as string[], fail = [] as string[] } = {}) {
      held.clear();
      proxyFetch.mockImplementation(async (path: string, init?: RequestInit) => {
        const request = `${init?.method ?? 'GET'} ${path}`;
        if (hold.includes(request)) await new Promise<void>((done) => held.set(request, done));
        if (fail.includes(request))
          return { ok: false, status: 500, json: async () => ({ detail: 'Server error' }) };
        if (path.startsWith(`${USERS}?`))
          return {
            ok: true,
            status: 200,
            json: async () => ({
              count: 3,
              next: null,
              previous: null,
              results: [{ ...user(1), is_superuser: true }, user(2), user(3)],
            }),
          };
        if (path.startsWith('/api/v1/media/management/comments/email-setting/'))
          return {
            ok: true,
            status: 200,
            json: async () => JSON.parse(String(init?.body ?? '{"email_enabled":true}')),
          };
        return { ok: true, status: 200, json: async () => ({}) };
      });
    }

    const requests = (): string[] =>
      proxyFetch.mock.calls.map(([path, init]) => `${init?.method ?? 'GET'} ${path}`);
    const listLoads = () => requests().filter((r) => r.startsWith(`GET ${USERS}?`)).length;
    const patches = () => requests().filter((r) => r.startsWith('PATCH'));
    const settle = () => new Promise((done) => setTimeout(done, 0));
    const row = (username: string) => screen.getByText(username).closest('tr')!;
    const rowButton = (username: string, icon: string) =>
      row(username).querySelector(`.lucide-${icon}`)!.closest('button')!;
    const passwordField = () => screen.getByPlaceholderText('Leave blank to keep current password');
    const emailSwitch = () =>
      screen.getByRole('switch', { name: 'Email about comments awaiting approval' });
    const save = () => fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));

    async function edit(username: string) {
      renderPage();
      await screen.findByText(username);
      fireEvent.click(rowButton(username, 'pencil'));
      await screen.findByRole('switch', { name: 'Superuser' });
    }

    it('signs you out after a new password on your own account, without loading the list again', async () => {
      serve();
      await edit('user001');
      const loadsBefore = listLoads();

      fireEvent.change(passwordField(), { target: { value: 'quiet harbour 42' } });
      save();

      await waitFor(() => expect(logout).toHaveBeenCalledTimes(1));
      await settle();
      expect(patches()).toEqual([`PATCH ${USERS}1/`]);
      expect(listLoads()).toBe(loadsBefore);
      expect(toast.success).toHaveBeenCalledWith('User updated');
    });

    it('keeps you signed in when your own new password is only spaces', async () => {
      serve();
      await edit('user001');
      const loadsBefore = listLoads();

      fireEvent.change(passwordField(), { target: { value: '   ' } });
      save();

      await waitFor(() => expect(listLoads()).toBe(loadsBefore + 1));
      expect(logout).not.toHaveBeenCalled();
    });

    it('saves a changed comment email switch before your new password, then signs you out', async () => {
      serve();
      await edit('user001');
      await waitFor(() => expect(emailSwitch().hasAttribute('disabled')).toBe(false));

      fireEvent.click(emailSwitch());
      fireEvent.change(passwordField(), { target: { value: 'quiet harbour 42' } });
      save();

      await waitFor(() => expect(logout).toHaveBeenCalledTimes(1));
      expect(patches()).toEqual([`PATCH ${EMAIL_SETTING}`, `PATCH ${USERS}1/`]);
    });

    it('lets you flip the comment email switch back if your own save fails after saving it early', async () => {
      let failNextUserPatch = true;
      serve();
      const baseImpl = proxyFetch.getMockImplementation()!;
      proxyFetch.mockImplementation(async (path: string, init?: RequestInit) => {
        if (init?.method === 'PATCH' && path === `${USERS}1/` && failNextUserPatch) {
          failNextUserPatch = false;
          return {
            ok: false,
            status: 400,
            json: async () => ({ password: ['This password is too short.'] }),
          };
        }
        return baseImpl(path, init);
      });

      await edit('user001');
      await waitFor(() => expect(emailSwitch().hasAttribute('disabled')).toBe(false));

      fireEvent.click(emailSwitch());
      fireEvent.change(passwordField(), { target: { value: '123' } });
      save();

      await waitFor(() => expect(toast.error).toHaveBeenCalled());
      expect(logout).not.toHaveBeenCalled();

      fireEvent.click(emailSwitch());
      fireEvent.change(passwordField(), { target: { value: '' } });
      save();

      await waitFor(() => expect(toast.success).toHaveBeenCalledWith('User updated'));
      const emailPatches = proxyFetch.mock.calls
        .filter(([path, init]) => init?.method === 'PATCH' && path === EMAIL_SETTING)
        .map(([, init]) => JSON.parse(String(init?.body)));
      expect(emailPatches).toEqual([{ email_enabled: false }, { email_enabled: true }]);
    });

    it('does not toast "User saved" when both the early comment email save and your own user save fail', async () => {
      serve({ fail: [`PATCH ${EMAIL_SETTING}`, `PATCH ${USERS}1/`] });
      await edit('user001');
      await waitFor(() => expect(emailSwitch().hasAttribute('disabled')).toBe(false));

      fireEvent.click(emailSwitch());
      fireEvent.change(passwordField(), { target: { value: 'quiet harbour 42' } });
      save();

      await waitFor(() =>
        expect(toast.error).toHaveBeenCalledWith('Failed to update user', expect.anything())
      );
      expect(toast.error).toHaveBeenCalledTimes(1);
      expect(logout).not.toHaveBeenCalled();
    });

    it('saves a changed comment email switch before deactivating your own account, then signs you out', async () => {
      serve();
      await edit('user001');
      await waitFor(() => expect(emailSwitch().hasAttribute('disabled')).toBe(false));

      fireEvent.click(emailSwitch());
      fireEvent.click(screen.getByRole('switch', { name: 'Active' }));
      save();

      await waitFor(() => expect(logout).toHaveBeenCalledTimes(1));
      expect(patches()).toEqual([`PATCH ${EMAIL_SETTING}`, `PATCH ${USERS}1/`]);
    });

    it('keeps you signed in after a new password for another user and deactivating them', async () => {
      serve();
      await edit('user002');
      const loadsBefore = listLoads();

      fireEvent.change(passwordField(), { target: { value: 'quiet harbour 42' } });
      fireEvent.click(screen.getByRole('switch', { name: 'Active' }));
      save();

      await waitFor(() => expect(listLoads()).toBe(loadsBefore + 1));
      expect(patches()).toEqual([`PATCH ${USERS}2/`]);
      expect(logout).not.toHaveBeenCalled();
    });

    it('signs you out after deleting your own account, but not after deleting another user', async () => {
      serve();
      renderPage();
      await screen.findByText('user002');

      fireEvent.click(rowButton('user002', 'trash-2'));
      fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
      await waitFor(() => expect(toast.success).toHaveBeenCalledWith('User deleted'));
      expect(logout).not.toHaveBeenCalled();

      fireEvent.click(rowButton('user001', 'trash-2'));
      fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
      await waitFor(() => expect(logout).toHaveBeenCalledTimes(1));
      expect(requests()).toContain(`DELETE ${USERS}1/`);
    });

    const bulkActions = [
      {
        action: 'deactivate',
        method: 'PATCH',
        pastTense: 'deactivated',
        start: async () => fireEvent.click(screen.getByRole('button', { name: 'Deactivate' })),
      },
      {
        action: 'delete',
        method: 'DELETE',
        pastTense: 'deleted',
        start: async () => {
          fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
          fireEvent.click(await screen.findByRole('button', { name: 'Delete All' }));
        },
      },
    ];

    it.each(bulkActions)(
      'bulk $action runs the other users before your own row, then signs you out',
      async ({ method, pastTense, start }) => {
        serve({ hold: [`${method} ${USERS}2/`, `${method} ${USERS}3/`] });
        renderPage();
        await screen.findByText('user001');
        const loadsBefore = listLoads();
        fireEvent.click(screen.getByRole('checkbox', { name: 'Select all' }));

        await start();
        await waitFor(() => expect(held.size).toBe(2));
        await settle();
        expect(requests()).not.toContain(`${method} ${USERS}1/`);

        held.forEach((done) => done());
        await waitFor(() => expect(logout).toHaveBeenCalledTimes(1));
        expect(requests()).toContain(`${method} ${USERS}1/`);
        expect(toast.success).toHaveBeenCalledWith(`3 users ${pastTense}`);
        await settle();
        expect(listLoads()).toBe(loadsBefore);
      }
    );

    it.each(bulkActions)(
      'bulk $action keeps you signed in when your own row fails',
      async ({ method, pastTense, start }) => {
        serve({ fail: [`${method} ${USERS}1/`] });
        renderPage();
        await screen.findByText('user001');
        const loadsBefore = listLoads();
        fireEvent.click(screen.getByRole('checkbox', { name: 'Select all' }));

        await start();

        await waitFor(() => expect(toast.warning).toHaveBeenCalledWith(`2 ${pastTense}, 1 failed`));
        await waitFor(() => expect(listLoads()).toBe(loadsBefore + 1));
        expect(logout).not.toHaveBeenCalled();
      }
    );
  });
});
