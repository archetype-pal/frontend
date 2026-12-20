/** @vitest-environment node */
import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AUTH_TOKEN_COOKIE } from '@/lib/auth-token-cookie';
import { proxy } from './proxy';

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('proxy', () => {
  it('sets the CSP and its nonce on a page, without reading any configuration', () => {
    const response = proxy(new NextRequest('http://localhost:3000/lightbox'));

    const nonce = response.headers.get('x-nonce');
    expect(nonce).toBeTruthy();
    expect(response.headers.get('Content-Security-Policy')).toContain("default-src 'self'");
    expect(response.headers.get('x-middleware-rewrite')).toBeNull();
    expect(response.headers.get('location')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('leaves search routing to the search pages', () => {
    const response = proxy(new NextRequest('http://localhost:3000/search?keyword=Kelso'));

    expect(response.headers.get('location')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('sends a signed-out backoffice request to the sign-in page', () => {
    const response = proxy(new NextRequest('http://localhost:3000/backoffice/scribes'));

    expect(response.headers.get('location')).toBe(
      'http://localhost:3000/login?next=%2Fbackoffice%2Fscribes'
    );
    expect(response.headers.get('Content-Security-Policy')).toBeTruthy();
  });

  it('lets a backoffice request with the auth cookie through', () => {
    const request = new NextRequest('http://localhost:3000/backoffice', {
      headers: { cookie: `${AUTH_TOKEN_COOKIE}=token` },
    });

    expect(proxy(request).headers.get('location')).toBeNull();
  });

  describe('upstreams read from the environment at startup', () => {
    async function rewriteOf(env: Record<string, string>, path: string) {
      vi.resetModules();
      for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
      const { proxy } = await import('./proxy');
      const response = proxy(new NextRequest(`http://localhost:3000${path}`));
      vi.unstubAllEnvs();
      return response.headers.get('x-middleware-rewrite');
    }

    const oneDomain = {
      NEXT_PUBLIC_API_URL: 'https://site.test',
      NEXT_PUBLIC_IIIF_UPSTREAM: 'https://site.test',
      NEXT_PUBLIC_SITE_URL: 'https://site.test',
    };

    it('sends an image to the IIIF upstream, its identifier still encoded', async () => {
      const path = '/iiif-proxy/sipi/a%2Fb%20c.jp2/full/200,/0/default.jpg';

      expect(await rewriteOf(oneDomain, `${path}?v=1`)).toBe(
        'https://site.test/sipi/a%2Fb%20c.jp2/full/200,/0/default.jpg?v=1'
      );
    });

    it('reaches a localhost upstream over IPv4', async () => {
      const env = { ...oneDomain, NEXT_PUBLIC_IIIF_UPSTREAM: 'http://localhost:8182/' };

      expect(await rewriteOf(env, '/iiif-proxy/a.jp2/info.json')).toBe(
        'http://127.0.0.1:8182/a.jp2/info.json'
      );
    });

    it('sends media to the API only when it is on another origin', async () => {
      expect(await rewriteOf(oneDomain, '/media/a.jpg')).toBeNull();
      expect(
        await rewriteOf(
          { ...oneDomain, NEXT_PUBLIC_API_URL: 'http://api.test:8000' },
          '/media/a.jpg'
        )
      ).toBe('http://api.test:8000/media/a.jpg');
    });
  });
});
