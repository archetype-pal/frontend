import { beforeEach, describe, expect, it, vi } from 'vitest';

const { authFetch, cookieJar } = vi.hoisted(() => ({
  authFetch: vi.fn(),
  cookieJar: new Map<string, string>(),
}));
vi.mock('@/lib/api-fetch', () => ({ authFetch }));
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (cookieJar.has(name) ? { value: cookieJar.get(name) } : undefined),
  }),
}));

import { NextRequest } from 'next/server';
import { GET, PATCH } from './route';

const PROFILE = { id: 1, username: 'ed', is_staff: true, is_superuser: false };

function meRequest() {
  const cookie = [...cookieJar].map(([k, v]) => `${k}=${v}`).join('; ');
  return new NextRequest('http://site.test/api/auth/me', { headers: cookie ? { cookie } : {} });
}

function cleared(response: Response, name: string) {
  return response.headers.getSetCookie().some((c) => c.startsWith(`${name}=;`));
}

beforeEach(() => {
  authFetch.mockReset();
  cookieJar.clear();
});

describe('GET /api/auth/me', () => {
  it('answers a guest with a null user, without calling Django', async () => {
    const response = await GET(meRequest());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ user: null });
    expect(authFetch).not.toHaveBeenCalled();
  });

  it('re-issues a cookie written by document.cookie as HttpOnly, minting a session id', async () => {
    cookieJar.set('archetype_auth_token', 'tok');
    authFetch.mockResolvedValue(new Response(JSON.stringify(PROFILE)));

    const response = await GET(meRequest());

    expect(await response.json()).toEqual({ user: PROFILE });
    expect(response.cookies.get('archetype_auth_token')).toMatchObject({
      value: 'tok',
      httpOnly: true,
    });
    expect(response.cookies.get('archetype_session')?.value).toBeTruthy();
  });

  it('keeps the session id it already has, so the upload queue keeps running', async () => {
    cookieJar.set('archetype_auth_token', 'tok');
    cookieJar.set('archetype_session', 's1');
    authFetch.mockResolvedValue(new Response(JSON.stringify(PROFILE)));

    const response = await GET(meRequest());

    expect(response.cookies.get('archetype_session')?.value).toBe('s1');
  });

  it('signs out a revoked token', async () => {
    cookieJar.set('archetype_auth_token', 'dead');
    cookieJar.set('archetype_session', 's1');
    authFetch.mockResolvedValue(new Response('{}', { status: 401 }));

    const response = await GET(meRequest());

    expect(await response.json()).toEqual({ user: null });
    expect(cleared(response, 'archetype_auth_token')).toBe(true);
    expect(cleared(response, 'archetype_session')).toBe(true);
  });

  it('keeps the cookies through a backend outage', async () => {
    cookieJar.set('archetype_auth_token', 'tok');
    authFetch.mockResolvedValue(new Response('', { status: 503 }));

    const response = await GET(meRequest());

    expect(response.status).toBe(502);
    expect(response.headers.getSetCookie()).toEqual([]);
  });
});

function patchRequest(body: unknown, headers: Record<string, string> = {}) {
  const cookie = [...cookieJar].map(([k, v]) => `${k}=${v}`).join('; ');
  return new NextRequest('http://site.test/api/auth/me', {
    method: 'PATCH',
    headers: {
      'sec-fetch-site': 'same-origin',
      'content-type': 'application/json',
      ...(cookie ? { cookie } : {}),
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

describe('PATCH /api/auth/me', () => {
  const CHANGES = { first_name: 'Ada', last_name: 'Lovelace', email: 'ada@example.com' };

  it('refuses a cross-origin write without calling Django', async () => {
    cookieJar.set('archetype_auth_token', 'tok');

    const response = await PATCH(patchRequest(CHANGES, { 'sec-fetch-site': 'cross-site' }));

    expect(response.status).toBe(403);
    expect(authFetch).not.toHaveBeenCalled();
  });

  it('answers a guest with 401 without calling Django', async () => {
    const response = await PATCH(patchRequest(CHANGES));

    expect(response.status).toBe(401);
    expect(authFetch).not.toHaveBeenCalled();
  });

  it('sends the changes to Django and answers with the updated profile', async () => {
    cookieJar.set('archetype_auth_token', 'tok');
    const updated = { ...PROFILE, ...CHANGES };
    authFetch.mockResolvedValue(new Response(JSON.stringify(updated)));

    const response = await PATCH(patchRequest(CHANGES));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ user: updated });
    const [path, token, init] = authFetch.mock.calls[0];
    expect([path, token, init.method]).toEqual(['/api/v1/auth/profile', 'tok', 'PATCH']);
    expect(JSON.parse(init.body)).toEqual(CHANGES);
  });

  it.each([
    ['a French site', 'fr', 'en-US,en;q=0.9', 'fr'],
    ['a German site', 'de', 'en-US,en;q=0.9', 'de'],
    ['a site left in English', undefined, 'fr-FR,fr;q=0.9', 'en'],
  ])(
    'asks Django for errors in the language of %s, not of the browser',
    async (_case, siteLocale, browserLanguage, sent) => {
      cookieJar.set('archetype_auth_token', 'tok');
      if (siteLocale) cookieJar.set('NEXT_LOCALE', siteLocale);
      authFetch.mockResolvedValue(new Response(JSON.stringify(PROFILE)));

      await PATCH(patchRequest(CHANGES, { 'accept-language': browserLanguage }));

      expect(new Headers(authFetch.mock.calls[0][2].headers).get('accept-language')).toBe(sent);
    }
  );

  it("passes Django's field errors through", async () => {
    cookieJar.set('archetype_auth_token', 'tok');
    const errors = { email: ['Enter a valid email address.'] };
    authFetch.mockResolvedValue(new Response(JSON.stringify(errors), { status: 400 }));

    const response = await PATCH(patchRequest({ email: 'nope' }));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual(errors);
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  it('signs out a revoked token', async () => {
    cookieJar.set('archetype_auth_token', 'dead');
    cookieJar.set('archetype_session', 's1');
    authFetch.mockResolvedValue(new Response('{}', { status: 401 }));

    const response = await PATCH(patchRequest(CHANGES));

    expect(response.status).toBe(401);
    expect(cleared(response, 'archetype_auth_token')).toBe(true);
    expect(cleared(response, 'archetype_session')).toBe(true);
  });

  it('keeps the cookies when Django cannot be reached', async () => {
    cookieJar.set('archetype_auth_token', 'tok');
    authFetch.mockRejectedValue(new TypeError('fetch failed'));

    const response = await PATCH(patchRequest(CHANGES));

    expect(response.status).toBe(502);
    expect(response.headers.getSetCookie()).toEqual([]);
  });
});
