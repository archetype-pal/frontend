import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';

const push = vi.fn();
const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, refresh }) }));

import { AuthProvider, useAuth } from './auth-context';
import { getAuthSessionId } from '@/lib/auth-session';

const PROFILE = { id: 1, username: 'ed', is_staff: true, is_superuser: true };

function Probe() {
  const { user, isAuthenticated, isReady, logout } = useAuth();
  return (
    <>
      <p>{isReady ? `${isAuthenticated}:${user?.username ?? '-'}` : 'loading'}</p>
      <button onClick={logout}>sign out</button>
    </>
  );
}

function stubFetch(me: unknown, onLogout?: () => void) {
  const fetchMock = vi.fn(async (url: string) => {
    if (url === '/api/auth/me') return new Response(JSON.stringify({ user: me }));
    onLogout?.();
    return new Response(null, { status: 204 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
  document.cookie = 'archetype_session=; Path=/; Max-Age=0';
});

describe('AuthProvider', () => {
  it('is signed in exactly when /api/auth/me returns a profile', async () => {
    stubFetch(PROFILE);
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>
    );
    expect(await screen.findByText('true:ed')).toBeTruthy();
  });

  it('treats a guest as ready and signed out', async () => {
    stubFetch(null);
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>
    );
    expect(await screen.findByText('false:-')).toBeTruthy();
  });

  it('drops the session id before the revoke round trip resolves', async () => {
    document.cookie = 'archetype_session=s1; Path=/';
    let sessionDuringRevoke: string | null = 'unset';
    const fetchMock = stubFetch(PROFILE, () => (sessionDuringRevoke = getAuthSessionId()));
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>
    );
    await screen.findByText('true:ed');

    fireEvent.click(screen.getByText('sign out'));

    expect(getAuthSessionId()).toBeNull();
    expect(screen.getByText('false:-')).toBeTruthy();
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith('/api/auth/logout', { method: 'POST' })
    );
    expect(sessionDuringRevoke).toBeNull();
    expect(push).toHaveBeenCalledWith('/login');
  });

  it('forgets the pages kept from the session once the sign out is done', async () => {
    let finishLogout: () => void = () => {};
    const fetchMock = vi.fn(async (url: string) => {
      if (url === '/api/auth/me') return new Response(JSON.stringify({ user: PROFILE }));
      await new Promise<void>((resolve) => (finishLogout = resolve));
      return new Response(null, { status: 204 });
    });
    vi.stubGlobal('fetch', fetchMock);
    render(
      <AuthProvider>
        <Probe />
      </AuthProvider>
    );
    await screen.findByText('true:ed');

    fireEvent.click(screen.getByText('sign out'));
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith('/api/auth/logout', { method: 'POST' })
    );
    expect(refresh).not.toHaveBeenCalled();

    finishLogout();
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
  });

  it('shows the saved profile once a profile update resolves', async () => {
    const saved = { ...PROFILE, first_name: 'Edith' };
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async (_url: string, init?: RequestInit) =>
          new Response(JSON.stringify({ user: init?.method === 'PATCH' ? saved : PROFILE }))
      )
    );
    function Editor() {
      const { user, updateProfile } = useAuth();
      return (
        <>
          <p>{user ? `name:${user.first_name ?? '-'}` : 'loading'}</p>
          <button
            onClick={() => void updateProfile({ first_name: 'Edith', last_name: '', email: '' })}
          >
            save
          </button>
        </>
      );
    }
    render(
      <AuthProvider>
        <Editor />
      </AuthProvider>
    );
    await screen.findByText('name:-');

    fireEvent.click(screen.getByText('save'));

    expect(await screen.findByText('name:Edith')).toBeTruthy();
  });
});
