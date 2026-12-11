const normalizeBaseUrl = (value: string) => value.trim().replace(/\/+$/, '');

const rawApiBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim() || '';
const backendBaseUrl = rawApiBaseUrl
  ? normalizeBaseUrl(rawApiBaseUrl)
  : import.meta.env.DEV
    ? 'http://localhost:8080'
    : '';

export const env = {
  backendBaseUrl,
  isBackendConfigured: Boolean(backendBaseUrl),
  departmentOAuthClientId:
    import.meta.env.VITE_DEPARTMENT_OAUTH_CLIENT_ID?.trim() ||
    'civicpulse-department-web-client',
  departmentOAuthRedirectUri:
    import.meta.env.VITE_DEPARTMENT_OAUTH_REDIRECT_URI?.trim() ||
    `${window.location.origin}/oauth2/callback`,
  departmentPostLogoutRedirectUri:
    import.meta.env.VITE_DEPARTMENT_POST_LOGOUT_REDIRECT_URI?.trim() ||
    `${window.location.origin}/login`,
};
