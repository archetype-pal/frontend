/** @vitest-environment node */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.test');
  vi.stubEnv('NEXT_PUBLIC_IIIF_UPSTREAM', 'https://iiif.test');
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://site.test');
  vi.stubEnv('INTERNAL_API_URL', '');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('env on the server', () => {
  it('reads the public URLs, and uses the API one for its own fetches', async () => {
    const { env } = await import('./env');

    expect(env).toEqual({
      apiUrl: 'https://api.test',
      iiifUpstream: 'https://iiif.test',
      siteUrl: 'https://site.test',
      serverApiUrl: 'https://api.test',
    });
  });

  it('prefers INTERNAL_API_URL for its own fetches', async () => {
    vi.stubEnv('INTERNAL_API_URL', 'http://api');

    expect((await import('./env')).env.serverApiUrl).toBe('http://api');
  });

  it('refuses to start without a required URL', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '');

    await expect(import('./env')).rejects.toThrow('NEXT_PUBLIC_SITE_URL');
  });

  it('lets the build run without one', async () => {
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '');
    vi.stubEnv('NEXT_PHASE', 'phase-production-build');

    expect((await import('./env')).env.siteUrl).toBe('');
  });
});

describe('env in the browser', () => {
  function stubPage(dataset: Record<string, string>) {
    vi.stubGlobal('window', { location: { origin: 'https://page.test' } });
    vi.stubGlobal('document', { documentElement: { dataset } });
  }

  it('reads the API URL the root layout wrote on <html>', async () => {
    stubPage({ apiUrl: 'https://runtime-api.test' });
    const { env } = await import('./env');

    expect(env.apiUrl).toBe('https://runtime-api.test');
    expect(env.siteUrl).toBe('https://page.test');
  });

  it('falls back to its own origin', async () => {
    stubPage({});

    expect((await import('./env')).env.apiUrl).toBe('https://page.test');
  });
});
