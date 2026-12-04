const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');
const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export class ApiError extends Error {
  constructor(message, { status = 500, code = 'API_ERROR', details = null } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function getCookieValue(name) {
  if (typeof document === 'undefined' || !document.cookie) return '';
  const match = document.cookie.split('; ').find((row) => row.startsWith(`${name}=`));
  return match ? decodeURIComponent(match.split('=').slice(1).join('=')) : '';
}

export async function apiRequest(endpoint, options = {}) {
  const normalizedEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const url = `${API_BASE_URL}${normalizedEndpoint}`;
  const method = (options.method || 'GET').toUpperCase();
  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? 15000;
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  const csrfToken = STATE_CHANGING_METHODS.has(method) ? getCookieValue('resolveiq_csrf') : '';

  const headers = {
    Accept: 'application/json',
    ...(options.body && !(options.body instanceof FormData)
      ? { 'Content-Type': 'application/json' }
      : {}),
    ...(csrfToken ? { 'X-CSRF-Token': csrfToken } : {}),
    ...options.headers
  };

  try {
    const response = await fetch(url, {
      ...options,
      method,
      credentials: 'include',
      headers,
      signal: options.signal || controller.signal
    });

    const contentType = response.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    const payload = isJson ? await response.json() : await response.text();

    if (!response.ok) {
      if (
        response.status === 401 &&
        !normalizedEndpoint.startsWith('/auth/login') &&
        !normalizedEndpoint.startsWith('/auth/me')
      ) {
        window.dispatchEvent(new CustomEvent('resolveiq:unauthorized'));
      }

      const errorMessage =
        payload?.error?.message || payload?.message || `Request failed with status ${response.status}`;
      throw new ApiError(errorMessage, {
        status: response.status,
        code: payload?.error?.code || 'HTTP_ERROR',
        details: payload?.error?.details || null
      });
    }

    return payload;
  } catch (error) {
    if (error.name === 'AbortError') {
      throw new ApiError('Request timed out', { status: 408, code: 'TIMEOUT' });
    }
    if (error instanceof ApiError) {
      throw error;
    }
    throw new ApiError(error.message || 'Network request failed', {
      status: 0,
      code: 'NETWORK_ERROR'
    });
  } finally {
    clearTimeout(timeoutId);
  }
}

export function getHealthStatus() {
  return apiRequest('/health');
}
