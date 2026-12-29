import { getApiBaseUrl } from '../config/api';
import { getStoreActiveBranchId, getStoreToken } from '../store/apiBridge';
import {
  clearToken,
  getActiveBranchId,
  getToken,
  isTokenDueForRefresh,
  refreshJwtToken
} from './tokenManager';

export type QueryParams = Record<string, string | number | boolean | undefined | null>;

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  params?: QueryParams;
  branchId?: string | null;
  skipAuth?: boolean;
}

const inFlightGetRequests = new Map<string, Promise<any>>();

function buildUrl(endpoint: string, params?: QueryParams): string {
  const base = getApiBaseUrl();
  const normalizedEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  let url = `${base}${normalizedEndpoint}`;

  if (params) {
    const searchParams = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && value !== '') {
        searchParams.append(key, String(value));
      }
    }
    const qs = searchParams.toString();
    if (qs) {
      url += (url.includes('?') ? '&' : '?') + qs;
    }
  }
  return url;
}

async function executeRequest<T = any>(
  endpoint: string,
  options: ApiRequestOptions = {},
  isRetry = false
): Promise<T> {
  const { method = 'GET', body, headers: customHeaders, params, branchId, skipAuth = false } = options;

  if (!skipAuth && !isRetry) {
    if (await isTokenDueForRefresh()) {
      await refreshJwtToken();
    }
  }

  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...(!isFormData ? { 'Content-Type': 'application/json' } : {}),
    ...(customHeaders || {})
  };

  if (!skipAuth) {
    const token = (await getToken()) || getStoreToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
  }

  const resolvedBranchId =
    branchId !== undefined
      ? branchId
      : getStoreActiveBranchId() || (await getActiveBranchId());
  const cleanBranchId = String(resolvedBranchId || '').trim();
  if (cleanBranchId && !['all', 'null', 'undefined'].includes(cleanBranchId.toLowerCase())) {
    headers['x-branch-id'] = cleanBranchId;
  }

  const url = buildUrl(endpoint, params);
  const serializedBody =
    body === undefined || body === null
      ? undefined
      : isFormData || typeof body === 'string'
      ? (body as BodyInit)
      : JSON.stringify(body);

  const dedupeKey = method === 'GET' && !isRetry ? `${url}::${resolvedBranchId || ''}::${skipAuth ? 'pub' : 'auth'}` : null;
  if (dedupeKey && inFlightGetRequests.has(dedupeKey)) {
    return inFlightGetRequests.get(dedupeKey) as Promise<T>;
  }

  const runFetch = (async () => {
    try {
      const response = await fetch(url, {
        method,
        headers,
        ...(serializedBody !== undefined ? { body: serializedBody } : {})
      });

      if (response.status === 401 && !skipAuth && !isRetry) {
        const freshToken = await refreshJwtToken();
        if (freshToken) {
          return executeRequest<T>(endpoint, options, true);
        }
        await clearToken();
      }

      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(data?.message || `Request failed with status ${response.status}`);
      }
      return data as T;
    } catch (error: any) {
      console.warn(`[API] ${method} ${endpoint} error:`, error?.message || error);
      throw error;
    } finally {
      if (dedupeKey) {
        inFlightGetRequests.delete(dedupeKey);
      }
    }
  })();

  if (dedupeKey) {
    inFlightGetRequests.set(dedupeKey, runFetch);
  }
  return runFetch;
}

export const apiClient = {
  request<T = any>(endpoint: string, options?: ApiRequestOptions): Promise<T> {
    return executeRequest<T>(endpoint, options);
  },

  get<T = any>(endpoint: string, options?: Omit<ApiRequestOptions, 'method' | 'body'>): Promise<T> {
    return executeRequest<T>(endpoint, { ...options, method: 'GET' });
  },

  post<T = any>(
    endpoint: string,
    body?: unknown,
    options?: Omit<ApiRequestOptions, 'method' | 'body'>
  ): Promise<T> {
    return executeRequest<T>(endpoint, { ...options, method: 'POST', body });
  },

  put<T = any>(
    endpoint: string,
    body?: unknown,
    options?: Omit<ApiRequestOptions, 'method' | 'body'>
  ): Promise<T> {
    return executeRequest<T>(endpoint, { ...options, method: 'PUT', body });
  },

  patch<T = any>(
    endpoint: string,
    body?: unknown,
    options?: Omit<ApiRequestOptions, 'method' | 'body'>
  ): Promise<T> {
    return executeRequest<T>(endpoint, { ...options, method: 'PATCH', body });
  },

  delete<T = any>(endpoint: string, options?: Omit<ApiRequestOptions, 'method'>): Promise<T> {
    return executeRequest<T>(endpoint, { ...options, method: 'DELETE' });
  }
};

export default apiClient;
