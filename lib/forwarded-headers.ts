import type { NextRequest } from 'next/server';
import { coerceLocale, LOCALE_COOKIE } from '@/lib/locale';

// Client IP and locale, so Django's throttles and logs see the visitor rather
// than this container, and error messages keep the user's language.
export const CLIENT_REQUEST_HEADERS = ['accept-language', 'x-forwarded-for', 'x-real-ip'] as const;

export function pickHeaders(source: Headers, names: readonly string[]): Headers {
  const picked = new Headers();
  for (const name of names) {
    const value = source.get(name);
    if (value) picked.set(name, value);
  }
  return picked;
}

export function clientHeadersInSiteLocale(request: NextRequest): Headers {
  const headers = pickHeaders(request.headers, CLIENT_REQUEST_HEADERS);
  headers.set('accept-language', coerceLocale(request.cookies.get(LOCALE_COOKIE)?.value));
  return headers;
}
