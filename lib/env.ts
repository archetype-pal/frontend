// The public URLs are read when the server starts, so one image serves every
// host. Read them by variable name: Next inlines a literal
// `process.env.NEXT_PUBLIC_X` into the bundle at build time.
function requireEnv(key: string): string {
  const value = process.env[key]?.trim();
  if (value) return value;
  // `next build` loads every route but renders none that needs these.
  if (process.env.NEXT_PHASE === 'phase-production-build') return '';
  throw new Error(`Missing required environment variable: ${key}`);
}

function readServerEnv() {
  const apiUrl = requireEnv('NEXT_PUBLIC_API_URL');
  return {
    apiUrl,
    iiifUpstream: requireEnv('NEXT_PUBLIC_IIIF_UPSTREAM'),
    siteUrl: requireEnv('NEXT_PUBLIC_SITE_URL'),
    // Server-side fetch base. In the containerized dev mode the backend is only
    // reachable from inside the container via host.docker.internal, while the
    // browser must keep the localhost URL — INTERNAL_API_URL (never sent to the
    // browser) carries the server-side override and falls back to the public
    // URL when unset (host pnpm mode, production).
    serverApiUrl: process.env.INTERNAL_API_URL?.trim() || apiUrl,
  };
}

// The root layout writes the API URL on `<html data-api-url>`, which is parsed
// before any script runs and needs no CSP nonce.
function readBrowserEnv(): ReturnType<typeof readServerEnv> {
  const siteUrl = window.location.origin;
  const apiUrl = document.documentElement.dataset.apiUrl || siteUrl;
  return { apiUrl, siteUrl, serverApiUrl: apiUrl, iiifUpstream: '' };
}

export const env = typeof window === 'undefined' ? readServerEnv() : readBrowserEnv();
