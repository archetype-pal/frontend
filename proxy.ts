import { NextResponse, type NextRequest } from 'next/server';
import { AUTH_TOKEN_COOKIE } from '@/lib/auth-token-cookie';
import { env } from '@/lib/env';

// Security headers, the backoffice sign-in redirect and the image and media
// upstreams (`rewrites()` would fix their hosts at build time). Site
// configuration is read where it is used: each switchable section 404s itself
// from its layout (`lib/route-gates.ts`), and search redirects to an enabled
// category from its pages.

const isProduction = process.env.NODE_ENV === 'production';

// Dev keeps 'unsafe-inline'/'unsafe-eval' so React Fast Refresh works; prod
// keeps nonce support but allows same-origin script chunks explicitly.
function buildCsp(nonce: string): string {
  const directives: string[] = [
    "default-src 'self'",
    isProduction
      ? `script-src 'self' 'nonce-${nonce}'`
      : `script-src 'self' 'unsafe-inline' 'unsafe-eval'`,
    "style-src 'self' 'unsafe-inline'",
    isProduction ? "img-src 'self' data: blob: https:" : "img-src 'self' data: blob: https: http:",
    "font-src 'self' data:",
    isProduction ? "connect-src 'self' https:" : "connect-src 'self' https: http: ws: wss:",
    "frame-src 'self' https://www.youtube.com https://www.youtube-nocookie.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
  ];
  if (isProduction) {
    directives.push('upgrade-insecure-requests');
  }
  return directives.join('; ');
}

function attachSecurityHeaders(response: NextResponse, nonce: string, csp: string): NextResponse {
  response.headers.set('Content-Security-Policy', csp);
  if (isProduction) {
    response.headers.set(
      'Strict-Transport-Security',
      'max-age=31536000; includeSubDomains; preload'
    );
  }
  response.headers.set('x-nonce', nonce);
  return response;
}

// Node ≥17 resolves `localhost` IPv6-first, and on WSL/Windows dev machines an
// unrelated process can shadow the port on ::1 (observed: a Windows service on
// [::]:1024 answering 404s in SIPI's place). The Next server fetches these
// upstreams in Node, so pin loopback to IPv4.
const toIPv4Loopback = (url: string) =>
  url.replace(/^(https?:\/\/)localhost(?=[:/]|$)/, '$1127.0.0.1');

/**
 * Where the Next server fetches a same-origin image or media path from, or null
 * for a path it serves itself. `/media` needs this only when the API is on
 * another origin; on one domain, nginx serves it.
 */
function upstreamUrl({ pathname, search }: { pathname: string; search: string }): string | null {
  if (pathname.startsWith('/iiif-proxy/')) {
    const upstream = toIPv4Loopback(env.iiifUpstream.replace(/\/$/, ''));
    return `${upstream}${pathname.slice('/iiif-proxy'.length)}${search}`;
  }
  if (
    pathname.startsWith('/media/') &&
    new URL(env.apiUrl).origin !== new URL(env.siteUrl).origin
  ) {
    return `${env.apiUrl.replace(/\/$/, '')}${pathname}${search}`;
  }
  return null;
}

export function proxy(request: NextRequest) {
  const upstream = upstreamUrl(request.nextUrl);
  if (upstream) return NextResponse.rewrite(upstream);

  const { pathname } = request.nextUrl;

  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const csp = buildCsp(nonce);

  // Propagate nonce + CSP into the inner request so RSC components can read
  // them via headers() — needed for Next's nonce-aware script injection.
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('content-security-policy', csp);

  if (pathname === '/backoffice' || pathname.startsWith('/backoffice/')) {
    const tokenCookie = request.cookies.get(AUTH_TOKEN_COOKIE)?.value;
    if (!tokenCookie) {
      const url = request.nextUrl.clone();
      url.pathname = '/login';
      url.searchParams.set('next', pathname);
      return attachSecurityHeaders(NextResponse.redirect(url), nonce, csp);
    }
  }

  return attachSecurityHeaders(
    NextResponse.next({ request: { headers: requestHeaders } }),
    nonce,
    csp
  );
}

// Every HTML response needs the CSP. API routes, Next internals and static
// assets are excluded: they don't render HTML, and a CSP on an asset just
// bloats the request.
export const config = {
  matcher: [
    // Unconditional: a prefetched image still needs its upstream.
    '/iiif-proxy/:path*',
    '/media/:path*',
    {
      source: '/((?!api|_next/static|_next/image|favicon.ico).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
