export interface ApiResponseEnvelope<T = unknown> {
  success: boolean;
  message: string;
  data: T;
  code?: string;
  details?: unknown;
}

export class ApiClientError extends Error {
  statusCode: number;
  code: string;
  details: unknown;

  constructor(
    message: string,
    { statusCode = 500, code = 'API_ERROR', details = null }: { statusCode?: number; code?: string; details?: unknown } = {}
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

let inFlightRefresh: Promise<boolean> | null = null;
let refreshBlockedUntil = 0;

const refreshSessionOnce = async (): Promise<boolean> => {
  if (Date.now() < refreshBlockedUntil) {
    return false;
  }
  if (!inFlightRefresh) {
    inFlightRefresh = fetch('/api/auth/refresh', {
      method: 'POST',
      credentials: 'include',
      headers: { Accept: 'application/json' },
    })
      .then((res) => {
        if (res.status === 401 || res.status === 429) {
          refreshBlockedUntil = Date.now() + (res.status === 429 ? 30_000 : 5_000);
        }
        return res.ok;
      })
      .catch(() => false)
      .finally(() => {
        inFlightRefresh = null;
      });
  }
  return inFlightRefresh;
};

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  skipAuthRefresh?: boolean;
}

/**
 * Typed fetch wrapper preserving PlayNexa HTTP-only cookie auth and single-flight refresh.
 */
export async function apiRequest<T = unknown>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<ApiResponseEnvelope<T>> {
  const { method = 'GET', body = null, headers = {}, skipAuthRefresh = false } = options;

  const requestHeaders: Record<string, string> = {
    Accept: 'application/json',
    ...headers,
  };

  const fetchOptions: RequestInit = {
    method,
    credentials: 'include',
    headers: requestHeaders,
  };

  if (body !== null && body !== undefined) {
    requestHeaders['Content-Type'] = 'application/json';
    fetchOptions.body = JSON.stringify(body);
  }

  let response = await fetch(path, fetchOptions);

  if (
    response.status === 401 &&
    !skipAuthRefresh &&
    !path.startsWith('/api/auth/login') &&
    !path.startsWith('/api/auth/admin/login') &&
    !path.startsWith('/api/auth/refresh')
  ) {
    const refreshed = await refreshSessionOnce();
    if (refreshed) {
      response = await fetch(path, fetchOptions);
    }
  }

  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json') ? await response.json() : null;

  if (!response.ok) {
    throw new ApiClientError(payload?.message || `Request failed with status ${response.status}`, {
      statusCode: response.status,
      code: payload?.code || 'HTTP_ERROR',
      details: payload?.details || null,
    });
  }

  return payload as ApiResponseEnvelope<T>;
}
