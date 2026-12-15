import { afterEach, describe, expect, it, vi } from 'vitest';

// Production shape: the browser-facing origin differs from the server-side base.
// That divergence is exactly what the re-hosting below exists to handle.
vi.mock('@/lib/env', () => ({
  env: {
    apiUrl: 'https://archetype.example',
    serverApiUrl: 'http://api',
    iiifUpstream: 'http://sipi:1024',
    siteUrl: 'https://archetype.example',
  },
}));

import { BackofficeApiError } from '@/services/backoffice/api-client';

import { changeUserPassword, getCarouselImageUrl, updateUserProfile } from './api';

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubFetch(response: Response) {
  const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(response);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

async function rejection(promise: Promise<unknown>) {
  return promise.then(
    () => expect.unreachable('expected a rejection'),
    (error: unknown) => error
  );
}

describe('getCarouselImageUrl', () => {
  it('falls back to the placeholder for empty values', () => {
    expect(getCarouselImageUrl(null)).toBe('/placeholder.svg');
    expect(getCarouselImageUrl(undefined)).toBe('/placeholder.svg');
    expect(getCarouselImageUrl('')).toBe('/placeholder.svg');
  });

  it('prefixes relative paths with the public origin', () => {
    expect(getCarouselImageUrl('media/carousel/a.jpg')).toBe(
      'https://archetype.example/media/carousel/a.jpg'
    );
    expect(getCarouselImageUrl('/media/carousel/a.jpg')).toBe(
      'https://archetype.example/media/carousel/a.jpg'
    );
  });

  it('re-hosts media URLs that carry the container-internal host', () => {
    // The footer is a Server Component, so DRF's build_absolute_uri sees Host: api
    // and serialises the logo as http://api/... — unresolvable from a browser, and
    // plain http on an https page. Passing it through broke every partner logo.
    expect(getCarouselImageUrl('http://api/media/partners/ahrc.png')).toBe(
      'https://archetype.example/media/partners/ahrc.png'
    );
  });

  it('rewrites a media URL already on the public origin to itself', () => {
    expect(getCarouselImageUrl('https://archetype.example/media/carousel/a.jpg')).toBe(
      'https://archetype.example/media/carousel/a.jpg'
    );
  });

  it('preserves the query string when re-hosting', () => {
    expect(getCarouselImageUrl('http://api/media/partners/a.png?v=2')).toBe(
      'https://archetype.example/media/partners/a.png?v=2'
    );
  });

  it('leaves genuinely external images untouched', () => {
    expect(getCarouselImageUrl('https://ahrc.ukri.org/assets/logo.png')).toBe(
      'https://ahrc.ukri.org/assets/logo.png'
    );
  });
});

describe('updateUserProfile', () => {
  const CHANGES = { first_name: 'Ada', last_name: 'King', email: 'ada@example.org' };

  it('sends the changes and answers with the saved profile', async () => {
    const saved = { id: 7, username: 'ada', ...CHANGES };
    const fetchMock = stubFetch(new Response(JSON.stringify({ user: saved })));

    await expect(updateUserProfile(CHANGES)).resolves.toEqual(saved);
    const [url, init] = fetchMock.mock.calls[0];
    expect([url, init?.method, JSON.parse(String(init?.body))]).toEqual([
      '/api/auth/me',
      'PATCH',
      CHANGES,
    ]);
  });

  it.each([
    [400, { email: ['Enter a valid email address.'] }],
    [401, { detail: 'Invalid token.' }],
  ])('rejects a %i with the parsed body', async (status, body) => {
    stubFetch(new Response(JSON.stringify(body), { status }));

    const error = await rejection(updateUserProfile(CHANGES));

    expect(error).toBeInstanceOf(BackofficeApiError);
    expect(error).toMatchObject({ status, body });
  });
});

describe('changeUserPassword', () => {
  const PASSWORDS = { current_password: 'old-secret', new_password: 'Ax-new-quill-9' };

  it('sends both passwords and resolves on 204', async () => {
    const fetchMock = stubFetch(new Response(null, { status: 204 }));

    await expect(changeUserPassword(PASSWORDS)).resolves.toBeUndefined();
    const [url, init] = fetchMock.mock.calls[0];
    expect([url, init?.method, JSON.parse(String(init?.body))]).toEqual([
      '/api/auth/change-password',
      'POST',
      PASSWORDS,
    ]);
  });

  it.each([
    [400, { new_password: ['This password is too common.'] }],
    [401, { detail: 'Invalid token.' }],
    [429, { detail: 'Request was throttled.' }],
  ])('rejects a %i with the parsed body', async (status, body) => {
    stubFetch(new Response(JSON.stringify(body), { status }));

    const error = await rejection(changeUserPassword(PASSWORDS));

    expect(error).toBeInstanceOf(BackofficeApiError);
    expect(error).toMatchObject({ status, body });
  });
});
