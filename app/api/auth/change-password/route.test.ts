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
import { POST } from './route';

const PASSWORDS = { current_password: 'old-secret', new_password: 'Ax-new-quill-9' };

function json(body: unknown, init?: ResponseInit) {
  return new Response(JSON.stringify(body), {
    ...init,
    headers: { 'content-type': 'application/json', ...init?.headers },
  });
}

function changeRequest(body: unknown, headers: Record<string, string> = {}) {
  const cookie = [...cookieJar].map(([k, v]) => `${k}=${v}`).join('; ');
  return new NextRequest('https://site.test/api/auth/change-password', {
    method: 'POST',
    headers: {
      'sec-fetch-site': 'same-origin',
      'content-type': 'application/json',
      ...(cookie ? { cookie } : {}),
      ...headers,
    },
    body: JSON.stringify(body),
  });
}

function cleared(response: Response, name: string) {
  return response.headers.getSetCookie().some((c) => c.startsWith(`${name}=;`));
}

beforeEach(() => {
  authFetch.mockReset();
  cookieJar.clear();
  cookieJar.set('archetype_auth_token', 'old-tok');
  cookieJar.set('archetype_session', 's1');
});

describe('POST /api/auth/change-password', () => {
  it('refuses a cross-origin write without calling Django', async () => {
    const response = await POST(changeRequest(PASSWORDS, { 'sec-fetch-site': 'cross-site' }));

    expect(response.status).toBe(403);
    expect(authFetch).not.toHaveBeenCalled();
  });

  it('answers a guest with 401 without calling Django', async () => {
    cookieJar.clear();

    const response = await POST(changeRequest(PASSWORDS));

    expect(response.status).toBe(401);
    expect(authFetch).not.toHaveBeenCalled();
  });

  it('asks for both passwords before calling Django', async () => {
    const response = await POST(changeRequest({ new_password: 'Ax-new-quill-9' }));

    expect(response.status).toBe(400);
    expect(authFetch).not.toHaveBeenCalled();
  });

  it('puts the new token in the HttpOnly cookie and keeps it out of the response', async () => {
    authFetch.mockResolvedValue(json({ auth_token: 'new-tok' }));

    const response = await POST(changeRequest(PASSWORDS, { 'x-forwarded-for': '203.0.113.7' }));

    expect(response.status).toBe(204);
    expect(await response.text()).toBe('');
    expect(response.cookies.get('archetype_auth_token')).toMatchObject({
      value: 'new-tok',
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
    });
    expect(response.cookies.get('archetype_session')?.value).toBe('s1');
    const [path, token, init] = authFetch.mock.calls[0];
    expect([path, token, init.method]).toEqual(['/api/v1/auth/change-password', 'old-tok', 'POST']);
    expect(JSON.parse(init.body)).toEqual(PASSWORDS);
    expect(new Headers(init.headers).get('x-forwarded-for')).toBe('203.0.113.7');
  });

  it.each([
    ['a French site', 'fr', 'en-US,en;q=0.9', 'fr'],
    ['a German site', 'de', 'en-US,en;q=0.9', 'de'],
    ['a site left in English', undefined, 'fr-FR,fr;q=0.9', 'en'],
  ])(
    'asks Django for errors in the language of %s, not of the browser',
    async (_case, siteLocale, browserLanguage, sent) => {
      if (siteLocale) cookieJar.set('NEXT_LOCALE', siteLocale);
      authFetch.mockResolvedValue(json({ auth_token: 'new-tok' }));

      await POST(changeRequest(PASSWORDS, { 'accept-language': browserLanguage }));

      expect(new Headers(authFetch.mock.calls[0][2].headers).get('accept-language')).toBe(sent);
    }
  );

  it.each([
    [400, { new_password: ['This password is too common.'] }, null],
    [429, { detail: 'Request was throttled.' }, '42'],
  ])('passes a %i through and keeps the cookies', async (status, body, retryAfter) => {
    authFetch.mockResolvedValue(
      json(body, { status, headers: retryAfter ? { 'retry-after': retryAfter } : {} })
    );

    const response = await POST(changeRequest(PASSWORDS));

    expect(response.status).toBe(status);
    expect(await response.json()).toEqual(body);
    expect(response.headers.get('retry-after')).toBe(retryAfter);
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  it('signs out a revoked token', async () => {
    authFetch.mockResolvedValue(json({ detail: 'Invalid token.' }, { status: 401 }));

    const response = await POST(changeRequest(PASSWORDS));

    expect(response.status).toBe(401);
    expect(cleared(response, 'archetype_auth_token')).toBe(true);
    expect(cleared(response, 'archetype_session')).toBe(true);
  });

  it('keeps the cookies when Django cannot be reached', async () => {
    authFetch.mockRejectedValue(new TypeError('fetch failed'));

    const response = await POST(changeRequest(PASSWORDS));

    expect(response.status).toBe(502);
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  it('answers 502 and keeps cookies if Django succeeds without an auth_token', async () => {
    authFetch.mockResolvedValue(json({}));

    const response = await POST(changeRequest(PASSWORDS));

    expect(response.status).toBe(502);
    expect(response.headers.getSetCookie()).toEqual([]);
  });
});
