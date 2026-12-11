import { env } from '../config/env';
import {
  ensureValidAccessToken,
  hasRefreshToken,
  logout,
  refreshAccessToken,
} from '../features/auth/authService';

const buildHeaders = (options: RequestInit, token: string | null): Headers => {
  const headers = new Headers(options.headers || {});
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (
    options.body !== undefined &&
    !(options.body instanceof FormData) &&
    !headers.has('Content-Type')
  ) {
    headers.set('Content-Type', 'application/json');
  }
  return headers;
};

const parseErrorMessage = async (res: Response): Promise<string> => {
  let errorMessage = `API request failed (${res.status})`;
  try {
    const errorText = await res.text();
    if (errorText) {
      const parsed = JSON.parse(errorText) as {
        message?: string;
        validationErrors?: Record<string, string>;
      };
      if (parsed.validationErrors && Object.keys(parsed.validationErrors).length > 0) {
        errorMessage = Object.values(parsed.validationErrors).join(', ');
      } else if (parsed.message) {
        errorMessage = parsed.message;
      }
    }
  } catch {
    // Ignore non-JSON error bodies and keep default error message
  }
  return errorMessage;
};

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export const apiClient = async (endpoint: string, options: RequestInit = {}) => {
  if (!env.backendBaseUrl) {
    throw new Error(
      'Backend API URL is not configured. Set VITE_API_BASE_URL for production builds.'
    );
  }

  let token: string | null = null;
  try {
    token = await ensureValidAccessToken();
  } catch {
    logout();
    throw new ApiError('Session expired. Please sign in again.', 401);
  }

  let res = await fetch(`${env.backendBaseUrl}${endpoint}`, {
    ...options,
    headers: buildHeaders(options, token),
  });

  if (res.status === 401 && hasRefreshToken()) {
    try {
      const refreshedToken = await refreshAccessToken();
      res = await fetch(`${env.backendBaseUrl}${endpoint}`, {
        ...options,
        headers: buildHeaders(options, refreshedToken),
      });
    } catch {
      logout();
      throw new ApiError('Session expired. Please sign in again.', 401);
    }
  }

  if (res.status === 401) {
    logout();
    throw new ApiError('Unauthorized', 401);
  }

  if (!res.ok) {
    const errorMessage = await parseErrorMessage(res);
    throw new ApiError(errorMessage, res.status);
  }

  if (res.status === 204 || res.status === 205) {
    return undefined;
  }

  const text = await res.text();
  if (!text) {
    return undefined;
  }

  return JSON.parse(text);
};
