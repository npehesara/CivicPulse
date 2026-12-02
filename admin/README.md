# CivicPulse Admin Frontend

React + TypeScript + Vite administrative console for CivicPulse.

## Environment Variables

Copy `.env.example` to `.env` for local development, or configure these variables in your production build environment:

- `VITE_API_BASE_URL` — Spring Boot backend base URL (defaults to `http://localhost:8080` in dev; **required** for production builds)
- `VITE_ADMIN_OAUTH_CLIENT_ID` — OAuth 2.1 public client ID (defaults to `civicpulse-admin-web-client`)
- `VITE_ADMIN_OAUTH_REDIRECT_URI` — OAuth callback URL (defaults to `${window.location.origin}/oauth2/callback`)
- `VITE_ADMIN_POST_LOGOUT_REDIRECT_URI` — OIDC post-logout redirect URL (defaults to `${window.location.origin}/login`)

### Matching Backend Environment Variables

When deploying to production, configure the Spring Boot backend (`SecurityConfig.java`) with matching comma-separated origins/URIs:

- `CORS_ALLOWED_ORIGINS` — e.g. `https://admin.example.com`
- `ADMIN_OAUTH_REDIRECT_URIS` — e.g. `https://admin.example.com/oauth2/callback`
- `ADMIN_OAUTH_POST_LOGOUT_REDIRECT_URIS` — e.g. `https://admin.example.com/login`

## Scripts

```bash
npm install
npm run dev
npm run lint
npm run build
```
