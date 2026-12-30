import { NextRequest, NextResponse } from 'next/server';
import { authFetch } from '@/lib/api-fetch';
import { AUTH_SESSION_COOKIE } from '@/lib/auth-token-cookie';
import { clearAuthCookies, getServerAuthToken, setAuthCookies } from '@/lib/auth-token-server';
import { clientHeadersInSiteLocale } from '@/lib/forwarded-headers';
import { crossOriginRefusal, isSameOriginRequest } from '@/lib/same-origin';

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) return crossOriginRefusal();

  const token = await getServerAuthToken();
  if (!token) return NextResponse.json({ detail: 'Not signed in.' }, { status: 401 });

  const passwords = await request.json().catch(() => null);
  if (
    typeof passwords?.current_password !== 'string' ||
    typeof passwords?.new_password !== 'string'
  ) {
    return NextResponse.json(
      { detail: 'The current and the new password are required.' },
      { status: 400 }
    );
  }

  const headers = clientHeadersInSiteLocale(request);
  headers.set('content-type', 'application/json');
  let change: Response;
  try {
    change = await authFetch('/api/v1/auth/change-password', token, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        current_password: passwords.current_password,
        new_password: passwords.new_password,
      }),
    });
  } catch {
    return NextResponse.json({ detail: 'Password change is unavailable.' }, { status: 502 });
  }
  if (!change.ok) {
    const retryAfter = change.headers.get('retry-after');
    const response = NextResponse.json(await change.json().catch(() => ({})), {
      status: change.status,
      headers: retryAfter ? { 'retry-after': retryAfter } : undefined,
    });
    if (change.status === 401) clearAuthCookies(response, request);
    return response;
  }

  const payload = await change.json().catch(() => null);
  const newToken = payload?.auth_token;
  if (typeof newToken !== 'string' || !newToken) {
    return NextResponse.json({ detail: 'Password change is unavailable.' }, { status: 502 });
  }
  const response = new NextResponse(null, { status: 204 });
  const sessionId = request.cookies.get(AUTH_SESSION_COOKIE)?.value ?? crypto.randomUUID();
  setAuthCookies(response, request, newToken, sessionId);
  return response;
}
