import { API_BASE_URL } from '@/src/config';
import {
  clearAuthSession,
  getLatestAccessToken,
  refreshStoredSessionDetailed,
} from '@/src/utils/authSession';

async function readResponsePayload(response: Response) {
  const rawPayload = await response.text();

  if (!rawPayload) {
    return null;
  }

  const contentType = response.headers.get('content-type') ?? '';

  if (!contentType.includes('application/json')) {
    return rawPayload;
  }

  try {
    return JSON.parse(rawPayload);
  } catch {
    return rawPayload;
  }
}

async function parseResponse(response: Response) {
  const payload = await readResponsePayload(response);

  if (!response.ok) {
    const validationMessages =
      payload && typeof payload === 'object' && 'errors' in payload && payload.errors
        ? Object.values(payload.errors as Record<string, unknown>)
            .flatMap((value) => (Array.isArray(value) ? value : [value]))
            .filter((value): value is string => typeof value === 'string' && value.length > 0)
        : [];
    const message =
      typeof payload === 'string'
        ? payload
        : payload?.message ||
          payload?.detail ||
          validationMessages.join(' ') ||
          payload?.title ||
          'İstek başarısız oldu. Lütfen tekrar deneyin.';

    const error = new Error(message) as Error & { status?: number; code?: string };
    error.status = response.status;
    if (payload && typeof payload === 'object' && 'code' in payload && typeof payload.code === 'string') {
      error.code = payload.code;
    }

    throw error;
  }

  return payload;
}

export async function apiRequest<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const requestUrl = `${API_BASE_URL}${endpoint}`;
  const requestHeaders = new Headers(options?.headers ?? {});
  requestHeaders.set('Accept', 'application/json');

  if (options?.body) {
    requestHeaders.set('Content-Type', 'application/json');
  }

  const authorizationHeader = requestHeaders.get('Authorization');
  const latestAccessToken = authorizationHeader ? getLatestAccessToken() : null;

  if (authorizationHeader && latestAccessToken) {
    requestHeaders.set('Authorization', `Bearer ${latestAccessToken}`);
  }

  let response = await fetch(requestUrl, {
    ...options,
    headers: requestHeaders,
  });

  if (
    response.status === 401 &&
    authorizationHeader &&
    !endpoint.includes('/api/User/login') &&
    !endpoint.includes('/api/User/refresh')
  ) {
    const refreshResult = await refreshStoredSessionDetailed();

    if (refreshResult.status === 'refreshed') {
      requestHeaders.set('Authorization', `Bearer ${refreshResult.session.accessToken}`);
      response = await fetch(requestUrl, {
        ...options,
        headers: requestHeaders,
      });

      if (response.status === 401) {
        await clearAuthSession();
      }
    }
  }

  return (await parseResponse(response)) as T;
}

export function withBearerToken(token: string): HeadersInit {
  return {
    Authorization: `Bearer ${token}`,
  };
}
