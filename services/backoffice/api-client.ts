import { proxyFetch } from '@/lib/api-fetch';

const TRANSIENT_STATUSES = [502, 503, 504];

async function fetchWithRetry(
  path: string,
  init?: RequestInit,
  retries = 2,
  delay = 500
): Promise<Response> {
  // Only retry idempotent methods. A transient 5xx (or a dropped socket) can
  // arrive AFTER the backend has already committed a non-idempotent write, so
  // blindly replaying POST/PATCH/DELETE risks duplicate writes.
  const method = (init?.method ?? 'GET').toUpperCase();
  const idempotent = method === 'GET' || method === 'HEAD';

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await proxyFetch(path, init);
      if (idempotent && attempt < retries && TRANSIENT_STATUSES.includes(res.status)) {
        await new Promise((r) => setTimeout(r, delay * (attempt + 1)));
        continue;
      }
      return res;
    } catch (err) {
      if (!idempotent || attempt === retries) throw err;
      await new Promise((r) => setTimeout(r, delay * (attempt + 1)));
    }
  }
  throw new Error('Retry limit exceeded');
}

export class BackofficeApiError extends Error {
  constructor(
    public status: number,
    public body: Record<string, unknown>
  ) {
    super(`API error ${status}`);
    this.name = 'BackofficeApiError';
  }
}

/**
 * Authenticated fetch wrapper for backoffice API endpoints.
 * Sends requests to the provided API path and adds the auth token header.
 */
async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetchWithRetry(path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  });

  await throwIfNotOk(res);

  // DELETE responses may have no body
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

/** Turn a failed response into a BackofficeApiError carrying the parsed body. */
export async function throwIfNotOk(res: Response): Promise<void> {
  if (res.ok) return;
  const body = await res.json().catch(() => ({}));
  throw new BackofficeApiError(res.status, body as Record<string, unknown>);
}

/** GET with auth. Pass `init` (e.g. `{ cache: 'no-store' }`) for fresh reads. */
export function backofficeGet<T>(path: string, init?: RequestInit): Promise<T> {
  return apiRequest<T>(path, init);
}

/** POST with auth + JSON body */
export function backofficePost<T>(path: string, data: unknown): Promise<T> {
  return apiRequest<T>(path, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

/** PUT with auth + JSON body */
export function backofficePut<T>(path: string, data: unknown): Promise<T> {
  return apiRequest<T>(path, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

/** PATCH with auth + JSON body */
export function backofficePatch<T>(path: string, data: unknown): Promise<T> {
  return apiRequest<T>(path, {
    method: 'PATCH',
    body: JSON.stringify(data),
  });
}

/** OPTIONS with auth: DRF's metadata for an endpoint, e.g. a field's choices. */
export function backofficeOptions<T>(path: string): Promise<T> {
  return apiRequest<T>(path, { method: 'OPTIONS' });
}

/** The values a list endpoint accepts for its `type` field (they are configured in the API's settings). */
export async function getTypeChoices(path: string): Promise<{ value: string; label: string }[]> {
  const metadata = await backofficeOptions<{
    actions: { POST: { type: { choices: { value: string; display_name: string }[] } } };
  }>(path);
  return metadata.actions.POST.type.choices.map((c) => ({ value: c.value, label: c.display_name }));
}

/** DELETE with auth */
export function backofficeDelete(path: string): Promise<void> {
  return apiRequest<void>(path, { method: 'DELETE' });
}

/**
 * Authenticated multipart fetch wrapper.
 * Sends FormData without setting Content-Type so the browser
 * automatically adds the correct multipart boundary.
 */
async function apiRequestFormData<T>(path: string, method: string, formData: FormData): Promise<T> {
  const res = await fetchWithRetry(path, {
    method,
    body: formData,
  });

  await throwIfNotOk(res);

  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

/** POST with auth + FormData body (multipart) */
export function backofficePostFormData<T>(path: string, formData: FormData): Promise<T> {
  return apiRequestFormData<T>(path, 'POST', formData);
}

/** PATCH with auth + FormData body (multipart) */
export function backofficePatchFormData<T>(path: string, formData: FormData): Promise<T> {
  return apiRequestFormData<T>(path, 'PATCH', formData);
}
