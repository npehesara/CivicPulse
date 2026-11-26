import { env } from '../config/env';
import { getAccessToken, logout } from '../features/auth/authService';

export const apiClient = async (endpoint: string, options: RequestInit = {}) => {
  const token = getAccessToken();
  const headers = new Headers(options.headers || {});

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  headers.set('Content-Type', 'application/json');

  const res = await fetch(`${env.backendBaseUrl}${endpoint}`, {
    ...options,
    headers,
  });

  if (res.status === 401) {
    // Basic handle: logout on 401. A real implementation would try to refresh here.
    logout();
    throw new Error('Unauthorized');
  }

  if (!res.ok) {
    let errorMessage = 'API Request failed';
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
    throw new Error(errorMessage);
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
