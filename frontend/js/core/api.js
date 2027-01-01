const DEFAULT_HEADERS = {
  Accept: 'application/json',
};

export class ApiClientError extends Error {
  constructor(message, { statusCode = 500, code = 'API_ERROR', details = null } = {}) {
    super(message);
    this.name = 'ApiClientError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

let inFlightRefresh = null;

const refreshSessionOnce = async () => {
  if (!inFlightRefresh) {
    inFlightRefresh = fetch('/api/auth/refresh', {
      method: 'POST',
      credentials: 'include',
      headers: { Accept: 'application/json' },
    })
      .then((res) => res.ok)
      .catch(() => false)
      .finally(() => {
        inFlightRefresh = null;
      });
  }
  return inFlightRefresh;
};

export const apiRequest = async (path, options = {}) => {
  const { method = 'GET', body = null, headers = {}, skipAuthRefresh = false } = options;

  const requestHeaders = {
    ...DEFAULT_HEADERS,
    ...headers,
  };

  const fetchOptions = {
    method,
    credentials: 'include',
    headers: requestHeaders,
  };

  if (body !== null && body !== undefined) {
    requestHeaders['Content-Type'] = 'application/json';
    fetchOptions.body = JSON.stringify(body);
  }

  let response = await fetch(path, fetchOptions);

  // Single-flight refresh retry on 401 (skip for auth login/refresh endpoints)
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

  return payload;
};
