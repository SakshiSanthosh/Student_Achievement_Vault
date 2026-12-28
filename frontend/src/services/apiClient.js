/**
 * apiClient.js
 * Centralized API client for communicating with the SAV backend server.
 * Handles JWT token injection, response normalization, and error handling.
 */

import { supabase } from './supabaseClient';
import { STORAGE_KEYS, saveToStorage } from './storage';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';
const TOKEN_KEY = 'smvitm_vault_auth_token';

let activeRefreshPromise = null;

export const getAuthToken = () => {
  return localStorage.getItem(TOKEN_KEY) || null;
};

export const setAuthToken = (token) => {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
};

export const clearAuthToken = () => {
  localStorage.removeItem(TOKEN_KEY);
};

async function resolveBearerToken(explicitHeaders = {}) {
  const existingAuth = explicitHeaders.Authorization || explicitHeaders.authorization;
  if (existingAuth) {
    return existingAuth;
  }

  try {
    const { data } = await supabase.auth.getSession();
    const sessionToken = data?.session?.access_token;
    if (sessionToken) {
      if (getAuthToken() !== sessionToken) {
        setAuthToken(sessionToken);
      }
      return `Bearer ${sessionToken}`;
    }
  } catch {
    // Fall back to cached token if Supabase client lookup fails unexpectedly
  }

  const cachedToken = getAuthToken();
  return cachedToken ? `Bearer ${cachedToken}` : null;
}

async function refreshSessionTokenOnce() {
  if (!activeRefreshPromise) {
    activeRefreshPromise = supabase.auth
      .refreshSession()
      .then(({ data, error }) => {
        const refreshedToken = !error ? data?.session?.access_token || null : null;
        if (refreshedToken) {
          setAuthToken(refreshedToken);
          return refreshedToken;
        }
        return null;
      })
      .catch(() => null)
      .finally(() => {
        activeRefreshPromise = null;
      });
  }
  return activeRefreshPromise;
}

function invalidateClientSession() {
  clearAuthToken();
  saveToStorage(STORAGE_KEYS.CURRENT_USER, null);
}

export class ApiError extends Error {
  constructor(message, status = 500, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
    this.code = (typeof data === 'object' && (data?.code || data?.error?.code)) || null;
  }
}

/**
 * Universal request handler
 */
async function request(endpoint, options = {}) {
  const normalizedEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  const url = `${API_BASE_URL}${normalizedEndpoint}`;
  const authHeader = await resolveBearerToken(options.headers);

  const headers = {
    Accept: 'application/json',
    ...(options.headers || {}),
  };

  if (authHeader) {
    headers['Authorization'] = authHeader;
  }

  let body = options.body;
  if (body && typeof body === 'object' && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(body);
  }

  const config = {
    method: options.method || 'GET',
    headers,
    body,
  };

  try {
    const res = await fetch(url, config);

    // Parse response
    let data;
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      data = await res.json();
    } else {
      data = await res.text();
    }

    if (!res.ok) {
      const errorMsg = (typeof data === 'object' && data?.error)
        ? (typeof data.error === 'string' ? data.error : (data.error.message || 'Request failed'))
        : (typeof data === 'object' && data?.message ? data.message : `HTTP ${res.status}: ${res.statusText}`);

      const isAuthCredentialEndpoint =
        normalizedEndpoint.startsWith('/auth/login') ||
        normalizedEndpoint.startsWith('/auth/change-password');

      if (res.status === 401 && !isAuthCredentialEndpoint) {
        if (!options._retried && !options.skipAuthRefresh) {
          const refreshedToken = await refreshSessionTokenOnce();
          if (refreshedToken) {
            return await request(endpoint, {
              ...options,
              _retried: true,
              headers: {
                ...(options.headers || {}),
                Authorization: `Bearer ${refreshedToken}`,
              },
            });
          }
        }
        if (!options.skipAuthClear) {
          invalidateClientSession();
        }
      }

      throw new ApiError(errorMsg, res.status, data);
    }

    // Backend responds with { success: true, data: ..., message: ... }
    if (typeof data === 'object' && data !== null && 'success' in data && 'data' in data) {
      return data.data;
    }

    return data;
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    // Network or offline failure
    throw new ApiError(err.message || 'Unable to connect to SAV server. Please ensure backend is running.', 0);
  }
}

export const apiClient = {
  get: (endpoint, options = {}) => request(endpoint, { ...options, method: 'GET' }),

  post: (endpoint, body, options = {}) => request(endpoint, { ...options, method: 'POST', body }),

  put: (endpoint, body, options = {}) => request(endpoint, { ...options, method: 'PUT', body }),

  patch: (endpoint, body, options = {}) => request(endpoint, { ...options, method: 'PATCH', body }),

  delete: (endpoint, options = {}) => request(endpoint, { ...options, method: 'DELETE' }),

  uploadFile: async (endpoint, file, extraFields = {}) => {
    const formData = new FormData();
    formData.append('file', file);
    Object.entries(extraFields).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        formData.append(key, value);
      }
    });

    return request(endpoint, {
      method: 'POST',
      body: formData,
    });
  },
};
