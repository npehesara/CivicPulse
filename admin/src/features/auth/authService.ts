import { env } from '../../config/env';

export interface OidcConfiguration {
  authorization_endpoint: string;
  token_endpoint: string;
  end_session_endpoint: string;
}

export interface TokenResponse {
  access_token: string;
  refresh_token?: string;
  id_token?: string;
  expires_in: number;
}

export interface JwtClaims {
  sub?: string;
  userId?: number;
  fullName?: string;
  roles?: string | string[];
  exp?: number;
  iat?: number;
}

const ACCESS_TOKEN_KEY = 'access_token';
const REFRESH_TOKEN_KEY = 'refresh_token';
const ID_TOKEN_KEY = 'id_token';
const OAUTH_STATE_KEY = 'oauth_state';
const OAUTH_VERIFIER_KEY = 'oauth_code_verifier';
const DEV_PREVIEW_KEY = 'admin_dev_preview';

const LEGACY_LOCAL_STORAGE_KEYS = [
  ACCESS_TOKEN_KEY,
  REFRESH_TOKEN_KEY,
  ID_TOKEN_KEY,
  OAUTH_STATE_KEY,
  OAUTH_VERIFIER_KEY,
];

let inFlightRefresh: Promise<string> | null = null;
const callbackExchangePromises = new Map<string, Promise<TokenResponse>>();

export const clearLegacyLocalStorageTokens = () => {
  try {
    for (const key of LEGACY_LOCAL_STORAGE_KEYS) {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage access errors in restricted environments
  }
};

// Clean up any legacy tokens left in localStorage from earlier builds on module load
clearLegacyLocalStorageTokens();

export const clearSession = () => {
  try {
    sessionStorage.removeItem(DEV_PREVIEW_KEY);
    sessionStorage.removeItem(ACCESS_TOKEN_KEY);
    sessionStorage.removeItem(REFRESH_TOKEN_KEY);
    sessionStorage.removeItem(ID_TOKEN_KEY);
    sessionStorage.removeItem(OAUTH_STATE_KEY);
    sessionStorage.removeItem(OAUTH_VERIFIER_KEY);
  } catch {
    // Ignore storage errors
  }
  clearLegacyLocalStorageTokens();
};

const getOidcConfiguration = (): OidcConfiguration => {
  if (!env.backendBaseUrl) {
    throw new Error(
      'Backend API URL is not configured. Set VITE_API_BASE_URL for production builds.'
    );
  }
  return {
    authorization_endpoint: `${env.backendBaseUrl}/oauth2/authorize`,
    token_endpoint: `${env.backendBaseUrl}/oauth2/token`,
    end_session_endpoint: `${env.backendBaseUrl}/connect/logout`,
  };
};

const generateRandomString = (length: number) => {
  const array = new Uint8Array(length);
  window.crypto.getRandomValues(array);
  return Array.from(array, (byte) => byte.toString(16).padStart(2, '0')).join('');
};

const generateCodeChallenge = async (codeVerifier: string) => {
  const encoder = new TextEncoder();
  const data = encoder.encode(codeVerifier);
  const digest = await window.crypto.subtle.digest('SHA-256', data);
  return btoa(String.fromCharCode(...new Uint8Array(digest)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
};

export const decodeJwt = (token: string): JwtClaims | null => {
  try {
    const parts = token.split('.');
    if (parts.length !== 3 || !parts[1]) {
      return null;
    }
    const base64Url = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const paddingLength = (4 - (base64Url.length % 4)) % 4;
    const base64 = base64Url.padEnd(base64Url.length + paddingLength, '=');
    const jsonPayload = decodeURIComponent(
      window
        .atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(jsonPayload) as JwtClaims;
  } catch {
    return null;
  }
};

export const isTokenExpired = (token: string, bufferSeconds = 0): boolean => {
  const claims = decodeJwt(token);
  if (!claims || typeof claims.exp !== 'number') {
    return true;
  }
  return Date.now() / 1000 >= claims.exp - bufferSeconds;
};

export const startLogin = async (options: { promptLogin?: boolean } = {}) => {
  const config = getOidcConfiguration();
  clearSession();
  callbackExchangePromises.clear();

  const state = generateRandomString(16);
  const codeVerifier = generateRandomString(32);
  const codeChallenge = await generateCodeChallenge(codeVerifier);

  sessionStorage.setItem(OAUTH_STATE_KEY, state);
  sessionStorage.setItem(OAUTH_VERIFIER_KEY, codeVerifier);

  const authUrl = new URL(config.authorization_endpoint);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('client_id', env.adminOAuthClientId);
  authUrl.searchParams.set('redirect_uri', env.adminOAuthRedirectUri);
  authUrl.searchParams.set('scope', 'openid profile offline_access');
  authUrl.searchParams.set('state', state);
  authUrl.searchParams.set('code_challenge', codeChallenge);
  authUrl.searchParams.set('code_challenge_method', 'S256');
  if (options.promptLogin !== false) {
    authUrl.searchParams.set('prompt', 'login');
  }

  window.location.assign(authUrl.toString());
};

export const handleCallback = async (code: string, state: string): Promise<TokenResponse> => {
  const callbackKey = `${code}::${state}`;
  const existing = callbackExchangePromises.get(callbackKey);
  if (existing) {
    return existing;
  }

  const exchangePromise = (async () => {
    const savedState = sessionStorage.getItem(OAUTH_STATE_KEY);
    const codeVerifier = sessionStorage.getItem(OAUTH_VERIFIER_KEY);

    sessionStorage.removeItem(OAUTH_STATE_KEY);
    sessionStorage.removeItem(OAUTH_VERIFIER_KEY);

    if (!savedState || !codeVerifier || state !== savedState) {
      throw new Error('Invalid OAuth state or missing PKCE verifier');
    }

    const config = getOidcConfiguration();
    const params = new URLSearchParams();
    params.set('grant_type', 'authorization_code');
    params.set('client_id', env.adminOAuthClientId);
    params.set('redirect_uri', env.adminOAuthRedirectUri);
    params.set('code', code);
    params.set('code_verifier', codeVerifier);

    const res = await fetch(config.token_endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params,
    });

    if (!res.ok) {
      let message = 'Token exchange failed';
      try {
        const errorData = (await res.json()) as { error_description?: string; error?: string };
        message = errorData.error_description || errorData.error || message;
      } catch {
        // Keep default message on non-JSON response
      }
      throw new Error(message);
    }

    const tokenData = (await res.json()) as TokenResponse;
    if (!tokenData.access_token || !decodeJwt(tokenData.access_token)) {
      throw new Error('Received an invalid access token from authorization server');
    }

    sessionStorage.removeItem(DEV_PREVIEW_KEY);
    sessionStorage.setItem(ACCESS_TOKEN_KEY, tokenData.access_token);
    if (tokenData.refresh_token) {
      sessionStorage.setItem(REFRESH_TOKEN_KEY, tokenData.refresh_token);
    } else {
      sessionStorage.removeItem(REFRESH_TOKEN_KEY);
    }
    if (tokenData.id_token) {
      sessionStorage.setItem(ID_TOKEN_KEY, tokenData.id_token);
    } else {
      sessionStorage.removeItem(ID_TOKEN_KEY);
    }
    clearLegacyLocalStorageTokens();

    return tokenData;
  })();

  callbackExchangePromises.set(callbackKey, exchangePromise);
  return exchangePromise;
};

export const refreshAccessToken = async (): Promise<string> => {
  if (inFlightRefresh) {
    return inFlightRefresh;
  }

  inFlightRefresh = (async () => {
    const refreshToken = sessionStorage.getItem(REFRESH_TOKEN_KEY);
    if (!refreshToken) {
      clearSession();
      throw new Error('No refresh token available');
    }

    const config = getOidcConfiguration();
    const params = new URLSearchParams();
    params.set('grant_type', 'refresh_token');
    params.set('client_id', env.adminOAuthClientId);
    params.set('refresh_token', refreshToken);

    const res = await fetch(config.token_endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: params,
    });

    if (!res.ok) {
      clearSession();
      let message = 'Session expired. Please sign in again.';
      try {
        const errorData = (await res.json()) as { error_description?: string; error?: string };
        if (errorData.error_description) {
          message = errorData.error_description;
        }
      } catch {
        // Keep default message
      }
      throw new Error(message);
    }

    const tokenData = (await res.json()) as TokenResponse;
    if (!tokenData.access_token || !decodeJwt(tokenData.access_token)) {
      clearSession();
      throw new Error('Invalid access token returned during refresh');
    }

    sessionStorage.setItem(ACCESS_TOKEN_KEY, tokenData.access_token);
    if (tokenData.refresh_token) {
      sessionStorage.setItem(REFRESH_TOKEN_KEY, tokenData.refresh_token);
    } else {
      sessionStorage.removeItem(REFRESH_TOKEN_KEY);
    }
    if (tokenData.id_token) {
      sessionStorage.setItem(ID_TOKEN_KEY, tokenData.id_token);
    }
    clearLegacyLocalStorageTokens();

    return tokenData.access_token;
  })().finally(() => {
    inFlightRefresh = null;
  });

  return inFlightRefresh;
};

export const ensureValidAccessToken = async (): Promise<string | null> => {
  if (isDevPreviewActive() && !getAccessToken()) {
    return null;
  }

  const token = getAccessToken();
  if (token && !isTokenExpired(token, 30)) {
    return token;
  }

  if (hasRefreshToken()) {
    return refreshAccessToken();
  }

  clearSession();
  return null;
};

export const isDevPreviewActive = () =>
  import.meta.env.DEV && sessionStorage.getItem(DEV_PREVIEW_KEY) === 'true';

export const enableDevPreview = () => {
  if (!import.meta.env.DEV) return;
  clearSession();
  sessionStorage.setItem(DEV_PREVIEW_KEY, 'true');
};

export const logout = () => {
  const idToken = sessionStorage.getItem(ID_TOKEN_KEY);
  clearSession();
  callbackExchangePromises.clear();

  // Spring Authorization Server's OidcLogoutAuthenticationProvider accepts expired
  // id_token_hint values (checking invalidation/audience/subject, not exp) while
  // strictly validating post_logout_redirect_uri against registered URIs.
  if (idToken && decodeJwt(idToken) && env.backendBaseUrl) {
    const logoutUrl = new URL(`${env.backendBaseUrl}/connect/logout`);
    logoutUrl.searchParams.set('id_token_hint', idToken);
    logoutUrl.searchParams.set('post_logout_redirect_uri', env.adminPostLogoutRedirectUri);
    window.location.assign(logoutUrl.toString());
    return;
  }

  window.location.replace('/login');
};

export const switchAccount = async () => {
  await startLogin({ promptLogin: true });
};

export const getAccessToken = () => sessionStorage.getItem(ACCESS_TOKEN_KEY);

export const hasRefreshToken = () => Boolean(sessionStorage.getItem(REFRESH_TOKEN_KEY));

export const isAuthenticated = (): boolean => {
  if (isDevPreviewActive()) {
    return true;
  }
  const token = getAccessToken();
  if (!token) {
    return false;
  }
  const claims = decodeJwt(token);
  if (!claims) {
    clearSession();
    return false;
  }
  return !isTokenExpired(token, 0);
};

export const canRestoreSession = (): boolean => {
  return isAuthenticated() || hasRefreshToken();
};

export const getUser = (): JwtClaims | null => {
  const token = getAccessToken();
  if (token) {
    const claims = decodeJwt(token);
    if (claims) {
      return claims;
    }
  }
  if (isDevPreviewActive()) {
    return {
      fullName: 'Preview Admin',
      roles: ['ADMIN'],
    };
  }
  return null;
};

export const getUserRoles = (): string[] => {
  const user = getUser();
  if (!user || !user.roles) return [];
  return Array.isArray(user.roles) ? user.roles : [user.roles];
};

export const hasRole = (role: string): boolean => {
  const roles = getUserRoles();
  return roles.includes(role) || roles.includes(`ROLE_${role}`);
};
